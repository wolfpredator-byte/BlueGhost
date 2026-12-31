// I menu delle schermate del gioco (#/b, #/b-idee/…): ogni casella apre il suo, accanto, con solo quello che può andare in quel posto.
// Si toccano, si sceglie e si chiudono, come le griglie dell'inventario in gioco. I clic li gestisce builder-idee.js.
import { parts, ic } from './builder-gioco.js';

export const SLOT_NAMES = { kinetic: 'Arma cinetica', energy: 'Arma energetica', power: 'Arma pesante', helmet: 'Elmo', arms: 'Guanti', chest: 'Corazza', legs: 'Gambali', classItem: 'Oggetto di classe' };
const SEARCH_FROM = 13; // sotto questo numero la ricerca è solo rumore

const search = (n, what) => n >= SEARCH_FROM ? `<input type="search" class="gx-mn-q" data-arm-q placeholder="Cerca ${what}" aria-label="Cerca ${what}">` : '';
// La scheda dell'oggetto sotto il puntatore sta dentro il menu, in fondo: non copre le altre scelte.
const info = (first) => `<div class="gx-mn-info" data-mn-info>${first || '<p>Passa su un pezzo per vedere cosa fa.</p>'}</div>`;
const grid = (tiles) => `<div class="gx-arm-shelf gx-mn-grid">${tiles.join('')}</div>`;
const shelf = (title, tiles) => tiles.length ? `<section class="gx-arm-shelf"><h4>${title}<small>${tiles.length}</small></h4><div class="gx-mn-grid">${tiles.join('')}</div></section>` : '';
const more = (text) => `<button type="button" class="gx-arm-all" data-arm-all>${text}</button>`;
const drop = (kind, slot, text) => `<button type="button" class="gx-mn-drop" data-slot-clear="${kind}:${slot}">${text}</button>`;

const tile = (esc, { attr, on, ex, icon, corner = '', find, label, body }) => `<button type="button" class="gx-mn-it ${ex ? 'ex' : ''} ${on ? 'on' : ''}" ${attr} data-arm-find="${esc(find.toLowerCase())}" aria-pressed="${!!on}" aria-label="${esc(label)}">
  ${ic(esc, icon)}${corner}<template>${body}</template></button>`;

// Potere in basso a destra come in gioco, grado in alto a sinistra.
const levels = (r) => `${r.tier ? `<i class="gx-mn-t t${r.tier}">G${r.tier}</i>` : ''}${r.power ? `<i class="gx-mn-n">${r.power}</i>` : ''}`;
const tuneText = (n) => `<p class="gx-mn-tune ${n === 2 ? 'ok' : ''}">${n === 2 ? 'Si può calibrare: +5 a una statistica, −5 a un\'altra.' : n === 1 ? 'Solo calibrazione bilanciata, +1 alle tre statistiche più basse: per scegliere la statistica serve il grado 5.' : 'Non si può calibrare: serve il grado 5.'}</p>`;
const gunTile = (r, on, esc) => tile(esc, { attr: `data-gun-pick="${esc(r.id)}"`, on, ex: r.exotic, icon: r.icon, find: `${r.name} ${r.type} ${r.element}`, label: r.name,
  corner: `${r.elIcon ? ic(esc, r.elIcon, 'gx-mn-el') : ''}${r.grade || ''}${levels(r)}`,
  body: `<b>${esc(r.name)}</b><small>${esc([r.type, r.element, r.exotic ? 'Esotica' : '', r.power ? `potere ${r.power}` : '', r.tier ? `grado ${r.tier}` : '', r.copies > 1 ? `${r.copies} copie` : ''].filter(Boolean).join(' · '))}</small>${r.perks?.length ? `<p>${esc(r.perks.join(' · '))}</p>` : ''}` });

const pieceTile = (p, slot, s, esc) => tile(esc, { attr: `data-piece="${esc(p.id)}" data-slot="${slot}"`, on: p.on, ex: p.exotic, icon: p.icon, find: `${p.name} ${p.set} ${p.model}`, label: `${p.name}, potere ${p.power}, totale ${p.total}`,
  corner: `<i class="gx-mn-sum">${p.total}</i>${levels(p)}`,
  body: `<b>${esc(p.name)}</b><small>${esc([p.exotic ? 'Esotica' : 'Leggendaria', p.power ? `potere ${p.power}` : '', p.tier ? `grado ${p.tier}` : 'senza grado', p.set, p.model].filter(Boolean).join(' · '))}</small><p class="gx-mn-st">${(p.base || []).map((v, i) => `<span class="${v >= 20 ? 'hi' : ''}">${esc(s.statNames[i])} <b>${v}</b></span>`).join('')}</p>${tuneText(p.tune)}${(p.setPerks || []).map(b => `<p class="gx-mn-set ${p.setWith + 1 >= b.n ? 'ok' : ''}"><b>${b.n} pezzi, ${p.setWith + 1 >= b.n ? 'acceso con questo' : `ne avresti ${p.setWith + 1}`}</b> ${esc(b.name)}: ${esc(b.description)}</p>`).join('')}` });

const catTile = (kind, e, on, esc) => tile(esc, { attr: `data-cat="${kind}:${esc(e.id)}"`, on, ex: true, icon: e.icon, find: `${e.name} ${e.type}`, label: e.name,
  body: `<b>${esc(e.name)}</b><small>${esc(e.type || '')} · Esotica</small><p>${esc((e.desc || '').split('\n')[0])}</p>` });

const infoOf = (name, sub, text, esc) => name ? `<b>${esc(name)}</b><small>${esc(sub)}</small>${text ? `<p>${esc(text)}</p>` : ''}` : '';

function weaponMenu(s, slot, esc) {
  const P = parts(s), w = P.weapon(slot), list = (P.m.rack || []).filter(r => r.slot === slot).sort((a, b) => (b.name === w.name) - (a.name === w.name) || b.exotic - a.exotic || a.type.localeCompare(b.type) || b.power - a.power);
  const cat = (P.m.catalog?.w || []).filter(e => e.slot === slot), t = (r) => gunTile(r, r.name === w.name, esc);
  const now = infoOf(w.name, [w.type, w.element, w.power ? `potere ${w.power}` : '', w.tier ? `grado ${w.tier}` : '', 'in uso'].filter(Boolean).join(' · '), (w.perks || []).map(p => p.name).join(' · ') || (w.ex ? (P.m.w?.desc || '').split('\n')[0] : ''), esc);
  return `${search(list.length || cat.length, 'per nome, tipo o elemento')}
    <div class="gx-mn-scroll">${s.profile ? (list.length ? shelf('Esotiche', list.filter(r => r.exotic).map(t)) + shelf('Leggendarie', list.filter(r => !r.exotic).map(t)) : '<p class="gx-pk-none">Non hai armi per questo posto.</p>')
      : shelf('Esotiche del gioco', cat.map(e => catTile('w', e, e.name === w.name, esc)))}</div>
    ${info(now)}<footer>${w.name ? drop('arma', slot, 'Togli') : ''}${more(s.profile ? 'Cerca tra tutte le armi del gioco' : 'Cerca anche le altre armi')}</footer>`;
}

function armorMenu(s, slot, esc) {
  const P = parts(s), a = P.armor(slot), list = P.m.owned?.[slot] || [], cat = (P.m.catalog?.x || []).filter(e => e.slot === slot), t = (p) => pieceTile(p, slot, s, esc);
  return `${search(list.length || cat.length, 'per nome o set')}
    <div class="gx-mn-scroll">${s.profile ? (list.length ? shelf('Esotiche', list.filter(p => p.exotic).map(t)) + shelf('Leggendarie', list.filter(p => !p.exotic).map(t)) : '<p class="gx-pk-none">Non hai armature per questo posto.</p>')
      : cat.length ? shelf('Esotiche del gioco', cat.map(e => catTile('x', e, e.name === a.name, esc))) : '<p class="gx-pk-none">Le armature leggendarie si scelgono tra le tue: <a href="#/me">accedi con Bungie</a>.</p>'}</div>
    ${info(infoOf(a.name, [SLOT_NAMES[slot], a.power ? `potere ${a.power}` : '', a.tier ? `grado ${a.tier}` : '', 'in uso'].filter(Boolean).join(' · '), a.ex ? (P.m.x?.desc || '').split('\n')[0] : '', esc))}<footer>${a.name ? drop('armatura', slot, 'Togli') : ''}${more(s.profile ? 'Trova il set migliore' : 'Tutte le esotiche')}</footer>`;
}

// Solo esotiche (dalla pagina della sottoclasse): armi o armature di qualunque posto.
function exoticMenu(s, kind, esc) {
  const P = parts(s), gun = kind === 'exoW', now = gun ? s.w : s.x;
  const mine = gun ? (P.m.rack || []).filter(r => r.exotic).map(r => gunTile(r, r.name === now?.name, esc)) : Object.entries(P.m.owned || {}).flatMap(([slot, l]) => l.filter(p => p.exotic).map(p => pieceTile(p, slot, s, esc)));
  const cat = (P.m.catalog?.[gun ? 'w' : 'x'] || []).map(e => catTile(gun ? 'w' : 'x', e, e.name === now?.name, esc)), tiles = s.profile ? mine : cat;
  return `${search(tiles.length, 'per nome')}<div class="gx-mn-scroll">${tiles.length ? grid(tiles) : '<p class="gx-pk-none">Non hai esotiche di questo tipo.</p>'}</div>
    ${info(infoOf(now?.name, 'in uso', ((gun ? P.m.w : P.m.x)?.desc || '').split('\n')[0], esc))}<footer>${more('Tutte le esotiche del gioco')}</footer>`;
}

// Super, granata, natura, frammento…: solo le alternative di quel posto, con il testo già leggibile.
function plugMenu(s, key, old, esc) {
  const x = (parts(s).m.sockets || []).find(k => k.k === key);
  if (!x) return subMenu(s, esc);
  const taken = (p) => p.on && p.hash !== old && x.count > 1;
  const list = [...x.plugs].sort((a, b) => (b.hash === old) - (a.hash === old) || taken(a) - taken(b));
  return `${search(list.length, 'per nome o effetto')}<div class="gx-mn-scroll"><div class="gx-arm-shelf gx-mn-rows">${list.map(p => `<button type="button" class="${p.hash === old ? 'on' : ''}" data-plug-pick="${esc(p.hash)}" data-arm-find="${esc(`${p.name} ${p.desc}`.toLowerCase())}" ${taken(p) ? 'disabled' : ''} aria-pressed="${p.hash === old}">
    ${ic(esc, p.icon)}<span><b>${esc(p.name)}${p.hash === old ? '<i>In uso</i>' : taken(p) ? '<i>Già in un altro posto</i>' : ''}${p.cap ? `<em>${p.cap} ${p.cap === 1 ? 'frammento' : 'frammenti'}</em>` : ''}</b><small>${esc(p.desc)}</small></span></button>`).join('')}</div></div>
    ${old && x.count > 1 ? `<footer><button type="button" class="gx-mn-drop" data-plug-pick="${esc(old)}">Togli</button></footer>` : ''}`;
}

// Un posto mod di un pezzo: la mod che c'è libera la sua energia, quindi le alternative si contano senza di lei.
function modMenu(s, slot, n, esc) {
  const S = s.modCat?.slots?.[slot]; if (!S) return null;
  const old = S.chosen[n], left = S.cap - S.used + (old?.cost || 0), full = !old && S.chosen.length >= 3;
  const row = (m) => { const on = old?.hash === m.hash, no = full ? 'Hai già tre mod: tocca quella da cambiare' : m.cost > left ? `Serve ${m.cost} di energia, ne restano ${left}` : '';
    return `<button type="button" class="${on ? 'on' : ''}" data-mod-pick="${m.hash}" data-arm-find="${esc(`${m.name} ${m.desc}`.toLowerCase())}" ${no && !on ? 'disabled' : ''} aria-pressed="${on}">${ic(esc, m.icon)}<span><b>${esc(m.name)}${on ? '<i>In uso</i>' : m.n ? '<i>Già su questo pezzo</i>' : ''}<em>${m.cost} energia</em></b><small>${esc(no && !on ? no : m.desc)}</small></span></button>`; };
  const list = [...S.all].sort((a, b) => (b.hash === old?.hash) - (a.hash === old?.hash) || (a.cost > left) - (b.cost > left) || a.name.localeCompare(b.name));
  return `${search(list.length, 'per nome o effetto')}<p class="gx-mn-energy"><b>${left}</b> di ${S.cap} di energia per questo posto</p>
    <div class="gx-mn-scroll"><div class="gx-arm-shelf gx-mn-rows">${list.map(row).join('')}</div></div>
    <footer>${old ? `<button type="button" class="gx-mn-drop" data-mod-pick="${old.hash}">Togli</button>` : ''}${s.modCat.fill ? `<button type="button" class="gx-arm-all" data-mod-fill>${s.modCat.fill.all ? 'Metti le mod consigliate su tutti i pezzi' : 'Riempi i pezzi vuoti con le consigliate'}</button>` : ''}</footer>`;
}

function subMenu(s, esc) {
  return `<div class="gx-mn-rows gx-mn-subs">${(s.subs || []).map(o => `<button type="button" class="${o.cur ? 'on' : ''}" data-sub-set="${esc(o.id)}" aria-pressed="${!!o.cur}">${ic(esc, o.icon)}<span><b>${esc(o.name)}${o.cur ? '<i>In uso</i>' : ''}</b></span></button>`).join('')}</div>`;
}

/** at: { gun, armor, mod, n, sock, old } dice quale casella è stata toccata. Null: quel pannello non ha un menu suo. */
export function slotMenu(open, s, at, esc) {
  const html = open === 'arma' ? weaponMenu(s, at.gun, esc) : open === 'armatura' ? armorMenu(s, at.armor, esc) : ['exoA', 'exoW'].includes(open) ? exoticMenu(s, open, esc) : open === 'mod' ? modMenu(s, at.mod, at.n, esc) : open === 'sotto' ? plugMenu(s, at.sock, at.old, esc) : null;
  return html && `<section class="gx-arm gx-mn">${html}</section>`;
}
export function menuTitle(open, s, at) {
  if (open === 'arma') return SLOT_NAMES[at.gun];
  if (open === 'armatura') return SLOT_NAMES[at.armor];
  if (open === 'mod') return `Mod: ${SLOT_NAMES[at.mod].toLowerCase()}`;
  if (open === 'sotto') return (parts(s).m.sockets || []).find(k => k.k === at.sock)?.label || 'Sottoclasse';
  return '';
}

// Mette il menu accanto alla casella: verso il centro dello schermo, mai oltre i bordi. Se di lato non c'è posto, sopra. Sul telefono sta in basso.
export function placeMenu(box, el) {
  const vw = document.documentElement.clientWidth, vh = innerHeight, top0 = 66;
  box.style.left = box.style.top = '';
  if (vw < 700 || !el) return;
  const r = el.getBoundingClientRect(), w = box.offsetWidth, h = box.offsetHeight, gap = 14, side = r.left + r.width / 2 < vw / 2 ? [r.right + gap, r.left - gap - w] : [r.left - gap - w, r.right + gap];
  const left = side.find(x => x >= 8 && x + w <= vw - 8);
  const wide = left == null || r.width > 260 || r.top > vh - 90;
  box.style.left = `${Math.max(8, Math.min(vw - w - 8, wide ? r.left + r.width / 2 - w / 2 : left))}px`;
  box.style.top = `${Math.max(top0, Math.min(vh - h - 12, wide ? r.top - h - gap : r.top - 10))}px`;
}
