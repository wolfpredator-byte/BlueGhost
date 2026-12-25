// Il deposito (#/me/deposito): every weapon and armor piece the player owns, in the vault or on a character.
// Art panels per element (weapons) or class (armor) on top, a sticky filter bar, then art cards grouped by slot.
// The filters live in the address (tipo, el, classe, rarita, dove, q) so a filtered view can be shared or reloaded.
import { drawLost } from './lost.js';
import { GRADES, GRADE_LABEL, gradeBadge } from './roll-grade.js';
const KINETIC = '#dfe8f3';
const ELEMENTS = { '3373582085': ['Cinetico', KINETIC], '2303181850': ['Arco', '#7aecf3'], '1847026933': ['Solare', '#f0631e'],
  '3454344768': ['Vuoto', '#b185df'], '151347233': ['Stasi', '#4d88ff'], '3949783978': ['Telascura', '#35e366'] };
// Element order as the Armi page shows them (an object with number-like keys would sort them by hash).
const EL_LIST = ['3373582085', '2303181850', '1847026933', '3454344768', '151347233', '3949783978'].map(h => [h, ELEMENTS[h]]);
const CLASSES = [['0', 'Titano', '#ee6a4f'], ['1', 'Cacciatore', '#5cc3e8'], ['2', 'Stregone', '#f0c04e']];
const CLASS_OF = Object.fromEntries(CLASSES.map(([k, n, c]) => [k, [n, c]]));
const SLOTS = { armi: [['kinetic', 'Cinetiche'], ['energy', 'Energetiche'], ['power', 'Pesanti']],
  armature: [['helmet', 'Elmi'], ['arms', 'Guanti'], ['chest', 'Corazze'], ['legs', 'Gambali'], ['classItem', 'Oggetti di classe']] };
const TIERS = [['6', 'Esotiche'], ['5', 'Leggendarie']];

export function viewVaultPage(p, params, { $app, esc, img, fmt, defLink, onRefresh, equipFlow, marks = {} }) {
  const items = gather(p);
  const link = (it) => defLink('DestinyInventoryItemDefinition', it.hash) + (it.plugs?.length ? `?r=${it.plugs.map(x => `${x.i}:${x.hash}`).join(',')}${it.alt?.length ? `&v=${it.alt.map(x => x.hash).join('.')}` : ''}` : ''); // v: i perk che la copia ha ma non sono attivi
  const st = { kind: params.get('tipo') === 'armature' ? 'armature' : 'armi', el: params.get('el') || '', cls: params.get('classe') || '',
    tier: params.get('rarita') || '', grade: params.get('voto') || '', where: params.get('dove') === 'eq' ? 'eq' : '', q: params.get('q') || '' };
  const n = (kind) => items.filter(it => it.kind === kind).length;
  $app.innerHTML = `<div class="vx va">
    <header class="vx-head"><div><p class="vx-eye">${esc(p.name || 'Il tuo arsenale')}</p><h1>Deposito</h1></div>
      <div class="vx-headr"><p class="vx-sum">${fmt(items.length)} oggetti · ${n('armi')} armi · ${n('armature')} armature${p.demo ? ' · <span class="vx-demo">profilo di prova</span>' : ''}</p>
        <nav class="vx-nav"><a href="#/me">Personaggi</a><a href="#/me/companion">Companion</a><a href="#/me/deposito" class="on">Tutti gli oggetti</a><a href="#/me/pulizia">Pulizia</a><a href="#/dotazioni">Dotazioni</a><button type="button" class="vx-refresh">Aggiorna</button></nav></div></header>
    <div class="va-losts"></div>
    <div class="va-panels"></div>
    <div class="vx-bar"></div>
    <div class="va-body"></div>
  </div>`;
  const root = $app.querySelector('.vx');
  const panels = root.querySelector('.va-panels'), bar = root.querySelector('.vx-bar'), body = root.querySelector('.va-body');
  root.querySelector('.vx-refresh').onclick = onRefresh;
  drawLost(root.querySelector('.va-losts'), p, { esc, img, equipFlow });

  // Panels: one per element (weapons) or class (armor), art from the strongest piece in it. Clicking filters, like the dots in the bar.
  const drawPanels = () => {
    const weapons = st.kind === 'armi';
    const groups = weapons ? EL_LIST.map(([h, [name, color]]) => ({ key: 'el', v: h, name, color, list: items.filter(it => it.kind === 'armi' && it.elementHash === h) }))
      : CLASSES.map(([k, name, color]) => ({ key: 'cls', v: k, name, color, list: items.filter(it => it.kind === 'armature' && String(it.classType) === k) }));
    panels.innerHTML = groups.map(g => {
      const best = [...g.list].sort((a, b) => (b.tierType - a.tierType) || (b.power || 0) - (a.power || 0))[0];
      const icon = g.list.find(it => it.elementIcon)?.elementIcon;
      return `<button type="button" class="va-p${st[g.key] === g.v ? ' on' : ''}${!g.list.length ? ' none' : ''}" data-set="${g.key}:${g.v}" style="--el:${g.color}">
        ${best?.screenshot ? `<img class="art" src="${img(best.screenshot)}" alt="" loading="lazy">` : ''}
        <span class="va-pt">${icon && weapons ? `<img src="${img(icon)}" alt="" width="22" height="22">` : ''}<b>${esc(g.name)}</b><small>${g.list.length}</small></span></button>`;
    }).join('');
  };

  // The bar: kind switch, element dots or class chips, rarity and equipped, search.
  const drawBar = () => {
    const weapons = st.kind === 'armi';
    const groupChips = weapons
      ? EL_LIST.map(([h, [name, color]]) => { const ic = items.find(it => it.elementHash === h && it.elementIcon)?.elementIcon;
          return `<button type="button" class="vs-dot${st.el === h ? ' on' : ''}" data-set="el:${h}" style="--el:${color}" title="${name}" aria-label="${name}" aria-pressed="${st.el === h}">${ic ? `<img src="${img(ic)}" alt="" width="20" height="20">` : name[0]}</button>`; }).join('')
      : CLASSES.map(([k, name, color]) => chip(st.cls === k, `data-set="cls:${k}" style="--el:${color}"`, name)).join('');
    bar.innerHTML = `<div class="vx-kind" role="tablist">${[['armi', 'Armi'], ['armature', 'Armature']].map(([k, l]) =>
        `<button type="button" role="tab" aria-selected="${st.kind === k}" data-kind="${k}" class="${st.kind === k ? 'on' : ''}">${l}<small>${n(k)}</small></button>`).join('')}</div>
      <div class="vx-chips">${groupChips}</div>
      <div class="vx-chips">${TIERS.map(([t, l]) => chip(st.tier === t, `data-set="tier:${t}"`, l)).join('')}${chip(st.where === 'eq', 'data-set="where:eq"', 'Equipaggiati')}</div>
      ${weapons ? `<div class="vx-chips" role="group" aria-label="Voto del roll">${[...GRADES, '-'].map(g => { const k = items.filter(it => it.kind === 'armi' && (it.grade?.g || '-') === g).length;
        return k ? `<button type="button" class="vx-chip${st.grade === g ? ' on' : ''}" aria-pressed="${st.grade === g}" data-set="grade:${g}" title="${g === '-' ? 'Esotiche, armi a tiro fisso o senza consigli' : GRADE_LABEL[g]}">${g === '-' ? 'Senza voto' : g} <small>${k}</small></button>` : ''; }).join('')}</div>` : ''}
      <label class="vx-search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg>
        <input type="search" value="${esc(st.q)}" placeholder="Nome, tipo o perk (es. Adagio)" aria-label="Cerca nel deposito"></label>`;
  };

  // Cards, one section per slot.
  const drawBody = () => {
    const weapons = st.kind === 'armi';
    const list = filtered(items, st);
    body.innerHTML = SLOTS[st.kind].map(([s, label]) => {
      const row = list.filter(it => it.slot === s);
      if (!row.length) return '';
      return `<section class="va-sec"><h2>${label}<small>${row.length}</small></h2><div class="va-grid">${row.map(it => `<a class="va-card${it.tierType === 6 ? ' exo' : ''}" href="${link(it)}" style="--el:${it.color}">
        <span class="shot">${it.screenshot ? `<img src="${img(it.screenshot)}" alt="" loading="lazy">` : ''}</span>
        <span class="row">${iconHtml(it, img)}<span class="t"><b>${esc(it.name)}</b><small>${it.elementIcon ? `<img class="vx-el" src="${img(it.elementIcon)}" alt="" width="14" height="14">` : ''}${esc(it.type || '')}${!weapons ? ` · ${esc(it.clsName)}` : ''}</small></span><span class="pw">${it.power || ''}</span></span>${gradeBadge(it.grade, esc)}${marks[it.instanceId] === 'junk' ? '<span class="va-junk">Da scartare</span>' : ''}
        ${weapons ? `<span class="traits">${it.traits.map(x => `<span title="${esc(x.name)}"><img src="${img(x.icon)}" alt="" loading="lazy">${esc(x.name)}</span>`).join('')}</span>`
          : `<span class="arm">${it.archetype && it.tierType === 6 ? `<em>${esc(it.archetype.name)}</em>` : '<span></span>'}<span class="tot"><b>${it.total}</b> statistiche</span></span>`}
        <span class="vx-where${it.equipped ? ' eq' : ''}">${it.equipped ? `Equipaggiato · ${esc(it.where)}` : esc(it.where)}</span></a>`).join('')}</div></section>`;
    }).join('') || '<p class="vx-none">Nessun oggetto con questi filtri.</p>';
  };

  // Keep the filters in the address without re-running the router.
  const remember = () => {
    const q = new URLSearchParams();
    if (st.kind === 'armature') q.set('tipo', 'armature');
    for (const [k, v] of [['el', st.el], ['classe', st.cls], ['rarita', st.tier], ['voto', st.kind === 'armi' && st.grade], ['dove', st.where], ['q', st.q.trim()]]) if (v) q.set(k, v);
    history.replaceState(null, '', `#/me/deposito${q.size ? '?' + q : ''}`);
  };
  const update = (all) => {
    if (all) drawPanels(); else panels.querySelectorAll('.va-p').forEach(b => { const [k, v] = b.dataset.set.split(':'); b.classList.toggle('on', st[k] === v); });
    const typing = document.activeElement?.matches('.vx-search input');
    if (!typing) drawBar();
    drawBody(); remember();
  };

  root.addEventListener('click', (e) => {
    const k = e.target.closest('[data-kind]');
    if (k) { if (st.kind !== k.dataset.kind) { Object.assign(st, { kind: k.dataset.kind, el: '', cls: '', grade: '' }); update(true); } return; }
    const b = e.target.closest('[data-set]');
    if (!b) return;
    const [key, val] = b.dataset.set.split(':');
    st[key] = st[key] === val ? '' : val;
    update(false);
  });
  let t = 0;
  root.addEventListener('input', (e) => {
    if (e.target.matches('.vx-search input')) { clearTimeout(t); t = setTimeout(() => { st.q = e.target.value; update(false); }, 150); }
  });
  update(true);
}

// Every weapon and armor piece the player owns, with what the cards need worked out once.
function gather(p) {
  const clsName = (c) => CLASS_OF[c.classType]?.[0] || c.className;
  return [
    ...p.vault.map(it => ({ ...it, where: 'Deposito' })),
    ...p.characters.flatMap(c => [...c.weapons, ...c.armor].map(it => ({ ...it, where: clsName(c), equipped: true }))),
    ...p.characters.flatMap(c => c.carried.map(it => ({ ...it, where: it.post ? `Smarriti · ${clsName(c)}` : clsName(c) }))),
  ].filter(it => it.itemType === 2 || it.itemType === 3).map(it => {
    const weapon = it.itemType === 3;
    const el = ELEMENTS[it.elementHash] || ['Cinetico', KINETIC];
    const cls = CLASS_OF[it.classType];
    return { ...it, kind: weapon ? 'armi' : 'armature',
      color: weapon ? el[1] : cls?.[1] || '#c9c2b0', elName: weapon ? (it.element || el[0]) : '', clsName: cls?.[0] || 'Tutte le classi',
      archetype: it.perks?.find(x => x.cat === 'intrinsics') || null,
      traits: (it.perks || []).filter(x => x.cat === 'frames'),
      total: it.base ? it.base.reduce((s, v) => s + v, 0) : 0 };
  });
}

function filtered(items, st) {
  const q = st.q.trim().toLowerCase();
  return items.filter(it => it.kind === st.kind && (!st.el || it.elementHash === st.el) && (!st.cls || String(it.classType) === st.cls)
      && (!st.tier || String(it.tierType) === st.tier) && (!st.where || it.equipped)
      && (!st.grade || (it.grade?.g || '-') === st.grade)
      && (!q || [it.name, it.type, it.elName, it.clsName, ...(it.perks || []).map(x => x.name)].join(' ').toLowerCase().includes(q)))
    .sort((a, b) => (b.power || 0) - (a.power || 0) || b.tierType - a.tierType);
}

const chip = (on, attrs, label) => `<button type="button" class="vx-chip${on ? ' on' : ''}" aria-pressed="${on}" ${attrs}>${label}</button>`;
const iconHtml = (it, img) => `<span class="vx-ic${it.tierType === 6 ? ' exo' : ''}"><img src="${img(it.icon)}" alt="" loading="lazy">${it.watermark ? `<img class="wm" src="${img(it.watermark)}" alt="" loading="lazy">` : ''}${it.masterwork ? '<i class="mw"></i>' : ''}</span>`;
