// Dotazioni (#/dotazioni): i 10 slot del gioco di ogni personaggio e le dotazioni salvate sul sito, legate all'account Bungie.
// Server: /api/me/loadouts (server/loadouts.js). Equipaggiare una dotazione del sito usa lo stesso piano del builder (equipFlow).
import { gradeBadge } from './roll-grade.js';
import { UNDO } from './loadout.js';

const CLASSES = { 0: 'Titano', 1: 'Cacciatore', 2: 'Stregone', 3: 'Tutte le classi' };
const SLOT_NAMES = { subclass: 'Sottoclasse', kinetic: 'Cinetica', energy: 'Energia', power: 'Potente', helmet: 'Elmo', arms: 'Braccia', chest: 'Torso', legs: 'Gambe', classItem: 'Oggetto di classe' };
const many = (n, one, more) => `${n} ${n === 1 ? one : more}`;
const ITEM = 'DestinyInventoryItemDefinition';
const ELEMENTS = [[/prisma/i, 'prisma'], [/arco/i, 'arco'], [/sol/i, 'solare'], [/vuoto/i, 'vuoto'], [/stasi/i, 'stasi'], [/telaggio|filament/i, 'telaggio']];
const elementOf = (sub) => ELEMENTS.find(([re]) => re.test(sub?.name || ''))?.[1] || '';
const ORDER = ['kinetic', 'energy', 'power', 'helmet', 'arms', 'chest', 'legs', 'classItem'];
const WEAPONS = new Set(['kinetic', 'energy', 'power']);

export async function viewLoadouts(params, { $app, api, esc, img, postJson, equipFlow, localBuilds = () => [], clearLocal = () => {}, stale }) {
  $app.innerHTML = '<div class="dz"><div class="dz-hero"><small>Build</small><h1>Dotazioni</h1><p class="muted">Carico le tue dotazioni…</p></div></div>';
  let data;
  try { data = await api('me/loadouts'); } catch (e) {
    if (stale()) return;
    $app.innerHTML = `<div class="dz"><header class="dz-hero"><small>Build</small><h1>Dotazioni</h1>
      <p>${esc(e.message)}</p><p style="margin-top:16px"><a class="dz-btn" href="#/me">Accedi con Bungie</a></p></header></div>`;
    return;
  }
  if (stale()) return;
  let char = data.characters.find(c => c.id === params.get('c')) || data.characters[0];
  let slot = 0, q = '', cls = 'mine', picking = false, issue = '', sort = 'updated';
  const name = (c) => CLASSES[c.classType] || c.className;

  // ---------- pezzi ----------
  const tile = (it, cls2 = '') => !it ? '' : `<a class="dz-it ${it.tier === 6 ? 'ex' : ''} ${cls2} ${it.missing ? 'gone' : ''} ${!it.missing && it.where && it.where !== char.id ? 'far' : ''} ${it.equipped && it.where === char.id ? 'on' : ''}"
    href="#/d/${ITEM}/${it.hash}" title="${esc(it.name)}${it.missing ? ' · non è più tra i tuoi oggetti' : it.where === 'vault' ? ' · nel deposito' : it.where && it.where !== char.id ? ' · su un altro personaggio' : ''}">
    <img src="${img(it.icon)}" alt="${esc(it.name)}" loading="lazy">${it.watermark ? `<img class="wm" src="${img(it.watermark)}" alt="">` : ''}${gradeBadge(it.grade, esc)}</a>`;
  const sorted = (items) => [...items].sort((a, b) => ORDER.indexOf(a.slot) - ORDER.indexOf(b.slot));

  // ---------- confronto con quello che il personaggio ha addosso ----------
  const compare = (l) => {
    const w = char.worn || {}, rows = [];
    if (l.subclass) {
      const now = w.subclass, have = new Set(now?.plugs || []), on = now?.hash === l.subclass.hash;
      const miss = on ? (l.subclassRaw?.plugs || []).flatMap(p => p.hashes).filter(h => !have.has(h)).length : 0;
      rows.push({ label: SLOT_NAMES.subclass, it: l.subclass, now, on, note: miss ? `${many(miss, 'scelta diversa', 'scelte diverse')} tra super, abilità, aspetti e frammenti` : '' });
    }
    for (const it of sorted(l.items)) rows.push({ label: SLOT_NAMES[it.slot] || it.type, it, now: w[it.slot], on: !it.missing && w[it.slot]?.id === it.id, note: '' });
    const lost = l.items.filter(i => i.missing).length;
    return { rows, lost, same: rows.length > 0 && !lost && rows.every(r => r.on && !r.note) };
  };
  const status = (l) => {
    if (l.classType !== char.classType && l.classType !== 3) return '';
    const r = compare(l);
    if (r.same) return '<span class="dz-on">Addosso</span>';
    if (!r.rows.length) return '';
    return `<span class="dz-on part">${r.rows.filter(x => x.on).length} su ${r.rows.length} addosso</span>`;
  };
  const cell = (it) => it ? `<span class="lo-c"><img src="${img(it.icon)}" alt="" loading="lazy">${esc(it.name)}${gradeBadge(it.grade, esc)}</span>` : '<span class="lo-c">—</span>';
  const table = (l) => { const r = compare(l); return `<div class="lo-tw"><table class="lo-t"><thead><tr><th>Slot</th><th>Nella dotazione</th><th>Addosso a ${esc(name(char))}</th></tr></thead><tbody>${r.rows.map(x =>
    `<tr class="${x.on && !x.note ? 'on' : ''}"><th>${x.label}</th><td>${cell(x.it)}${x.it.missing ? '<small class="lo-n">Non è più tra i tuoi oggetti</small>' : ''}${x.note ? `<small class="lo-n">${esc(x.note)}</small>` : ''}</td><td>${x.on ? 'Lo stesso' : cell(x.now)}</td></tr>`).join('')}</tbody></table></div>`; };

  // ---------- testata ----------
  const hero = () => `<header class="dz-hero" style="--emb:url('${img(char.emblem)}')">
    <div class="dz-top"><div><small>Build · Dotazioni</small><h1>Dotazioni</h1>
      <p>Salva le combinazioni di armi, armature, sottoclasse e mod che usi, ritrovale su ogni dispositivo ed equipaggiale con un clic. In alto i 10 slot del gioco del personaggio scelto.</p></div>
      <div class="dz-chars" role="group" aria-label="Personaggio">${data.characters.map(c => `<button type="button" class="dz-char" data-char="${c.id}" aria-pressed="${c.id === char.id}" style="--emb:url('${img(c.emblem)}')"><b>${esc(name(c))}</b><span>◆ ${c.light}</span></button>`).join('')}</div></div>
    ${data.demo ? '<p class="dz-demo">Profilo di prova: le dotazioni si salvano davvero, ma equipaggiare simula soltanto i passi.</p>' : ''}
    ${char.undo ? `<div class="dz-undo"><button type="button" class="dz-mini" id="loUndo">Torna a com'era</button><small class="muted">L'equipaggiamento di ${esc(name(char))} prima del cambio del ${new Date(char.undo).toLocaleString('it-IT', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}.</small><div id="loUndoOut"></div></div>` : ''}
    ${localBuilds().length ? `<div class="dz-undo"><small class="muted">${many(localBuilds().length, 'build è salvata', 'build sono salvate')} solo in questo browser.</small><button type="button" class="dz-mini" id="loImport">${localBuilds().length === 1 ? 'Portala' : 'Portale'} tra le dotazioni</button></div>` : ''}</header>`;

  // ---------- slot del gioco ----------
  const game = () => {
    const slots = data.game[char.id] || [];
    const g = slots[slot];
    return `<section class="dz-game" aria-labelledby="loGameT"><h2 id="loGameT">Nel gioco <small>i ${slots.length} slot di ${esc(name(char))}</small></h2>
      <div class="dz-slots">${slots.map(s => `<div><button type="button" class="dz-slot ${s.empty ? 'empty' : ''}" data-slot="${s.index}" aria-pressed="${s.index === slot}" aria-label="Slot ${s.index + 1}${s.name ? `: ${esc(s.name)}` : ', vuoto'}">
        ${s.color ? `<img class="dz-col" src="${img(s.color)}" alt="">` : ''}${s.icon ? `<img class="dz-ico" src="${img(s.icon)}" alt="">` : ''}<span class="dz-slot-n">${s.index + 1}</span></button>
        <span class="dz-slot-l ${s.empty ? 'muted' : ''}">${s.empty ? 'Vuoto' : esc(s.name || `Slot ${s.index + 1}`)}</span></div>`).join('')}</div>
      ${g ? `<div class="dz-detail">
        <div class="dz-detail-badge">${g.color ? `<img src="${img(g.color)}" alt="">` : ''}${g.icon ? `<img src="${img(g.icon)}" alt="">` : ''}</div>
        <div><h3>${g.empty ? `Slot ${g.index + 1} vuoto` : esc(g.name || `Slot ${g.index + 1}`)}</h3>
          ${g.empty ? '<p class="muted" style="margin:0">Salvaci quello che il personaggio ha addosso adesso.</p>' : `<div class="dz-row">${sorted(g.items.filter(i => i.slot !== 'subclass')).map(i => tile(i, 'sm')).join('')}${g.items.filter(i => i.slot === 'subclass').map(i => tile(i, 'sm sub')).join('')}</div>`}</div>
        <div class="dz-acts">${g.empty ? '' : '<button type="button" class="dz-btn" data-g="equip">Equipaggia in gioco</button><button type="button" class="dz-mini" data-g="copy">Copia tra le mie</button>'}
          <button type="button" class="dz-mini" data-g="pick">${g.empty ? 'Salva qui quello che indosso' : 'Sovrascrivi con quello che indosso'}</button></div>
        ${picking ? picker(g) : ''}
        <p class="dz-msg" id="loGameMsg" aria-live="polite" style="grid-column:1/-1;margin:0"></p></div>` : ''}</section>`;
  };
  // Nome, colore e icona dello slot, scelti tra quelli che il gioco permette.
  let pick = {};
  const picker = (g) => {
    const ch = data.choices;
    pick = { nameHash: pick.nameHash || (g.nameHash !== '0' ? g.nameHash : ch.names[0]?.hash), colorHash: pick.colorHash || (g.colorHash !== '0' ? g.colorHash : ch.colors[0]?.hash), iconHash: pick.iconHash || (g.iconHash !== '0' ? g.iconHash : ch.icons[0]?.hash) };
    return `<div class="dz-pick">
      <div class="dz-pick-row"><b>Nome</b><select id="loPickName">${ch.names.map(n => `<option value="${n.hash}" ${n.hash === pick.nameHash ? 'selected' : ''}>${esc(n.name)}</option>`).join('')}</select></div>
      <div class="dz-pick-row"><b>Colore</b>${ch.colors.map(c => `<button type="button" class="dz-sw" data-pk="colorHash" data-h="${c.hash}" aria-pressed="${c.hash === pick.colorHash}"><img src="${img(c.image)}" alt=""></button>`).join('')}</div>
      <div class="dz-pick-row"><b>Icona</b>${ch.icons.map(c => `<button type="button" class="dz-sw ic" data-pk="iconHash" data-h="${c.hash}" aria-pressed="${c.hash === pick.iconHash}"><img src="${img(c.image)}" alt=""></button>`).join('')}</div>
      <div class="dz-acts"><button type="button" class="dz-btn" data-g="save">Salva nello slot ${g.index + 1}</button><button type="button" class="dz-mini" data-g="cancel">Annulla</button>
        <small class="muted">Il gioco salva quello che ${esc(name(char))} ha addosso in questo momento, con aspetti, frammenti e mod.</small></div></div>`;
  };

  // ---------- dotazioni del sito ----------
  const matches = (l) => {
    if (cls === 'mine' && l.classType !== char.classType && l.classType !== 3) return false;
    if (cls !== 'mine' && cls !== 'all' && String(l.classType) !== cls) return false;
    if (!q) return true;
    const hay = [l.name, l.notes, l.subclass?.name, ...l.items.map(i => i.name), ...l.modList.map(m => m.name)].join(' ').toLowerCase();
    return q.split(/\s+/).every(w => hay.includes(w));
  };
  // Analisi come in DIM: ogni problema è un filtro, con quante dotazioni lo hanno.
  const ISSUES = [['missing', 'Oggetti mancanti', l => l.issues?.missing], ['obsolete', 'Mod obsolete', l => l.issues?.obsolete], ['upgrade', 'Armatura da potenziare', l => l.issues?.upgrade?.length]];
  const SORTS = { updated: ['Ultima modifica', (a, b) => b.updated - a.updated], name: ['Nome', (a, b) => a.name.localeCompare(b.name)], cls: ['Classe', (a, b) => a.classType - b.classType || a.name.localeCompare(b.name)] };
  const tagOf = (l) => (`${l.name} ${l.notes || ''}`.match(/#([\p{L}\d_-]+)/u) || [])[1] || '';
  const builderLink = (l, extra = '') => `#/b?${l.q}&l=${l.id}&n=${encodeURIComponent(l.name)}${extra}`;
  const card = (l) => {
    const items = sorted(l.items), guns = items.filter(i => WEAPONS.has(i.slot)), armor = items.filter(i => !WEAPONS.has(i.slot));
    const gone = items.filter(i => i.missing).length;
    const mine = data.characters.filter(c => c.classType === l.classType || l.classType === 3);
    const plugs = (l.subclass?.plugs || []).filter(p => /aspect|fragment|super/i.test(p.cat));
    return `<article class="dz-card" data-id="${l.id}" data-el="${elementOf(l.subclass)}">
      <div class="dz-card-h">${l.subclass ? `<img src="${img(l.subclass.icon)}" alt="">` : '<span></span>'}
        <div><h3>${esc(l.name)}</h3><small>${esc(CLASSES[l.classType] || '')}${l.subclass ? ` · ${esc(l.subclass.name)}` : ''} · ${new Date(l.updated).toLocaleDateString('it-IT', { day: 'numeric', month: 'short' })}</small></div>${status(l)}</div>
      ${items.length ? `<div class="dz-gear"><div class="dz-row">${guns.map(i => tile(i)).join('') || '<span class="muted">Nessuna arma</span>'}</div><div class="dz-row">${armor.map(i => tile(i, 'sm')).join('') || '<span class="muted">Nessuna armatura</span>'}</div></div>` : '<p class="muted" style="margin:0">Solo sottoclasse e mod: nessun pezzo salvato.</p>'}
      ${statStrip(l)}
      ${plugs.length || l.modList.length ? `<div class="dz-plugs">${plugs.map(p => `<img class="dz-plug round" src="${img(p.icon)}" alt="${esc(p.name)}" title="${esc(p.name)}">`).join('')}${l.modList.map(m => `<img class="dz-plug" src="${img(m.icon)}" alt="${esc(m.name)}" title="${esc(m.name)}">`).join('')}</div>` : ''}
      ${l.notes ? `<p class="dz-notes">${esc(l.notes)}</p>` : ''}
      ${gone ? `<p class="dz-warn" style="margin:0">${gone === 1 ? 'Un pezzo non è' : `${gone} pezzi non sono`} più tra i tuoi oggetti.</p>` : ''}
      ${l.issues?.obsolete ? `<p class="dz-warn" style="margin:0">${l.issues.obsolete === 1 ? 'Una mod non si può' : `${l.issues.obsolete} mod non si possono`} più inserire in quello slot.</p>` : ''}
      ${l.issues?.upgrade?.length ? `<p class="dz-warn" style="margin:0">Da potenziare per avere energia a sufficienza: ${l.issues.upgrade.map(esc).join(', ')}.</p>` : ''}
      <footer>${mine.length ? `${mine.length > 1 ? `<select data-who aria-label="Personaggio">${mine.map(c => `<option value="${c.id}" ${c.id === char.id ? 'selected' : ''}>${esc(name(c))} ◆ ${c.light}</option>`).join('')}</select>` : ''}
        <button type="button" class="dz-btn" data-a="equip">Equipaggia</button>` : '<span class="muted">Nessun personaggio di questa classe</span>'}${(l.classType === char.classType || l.classType === 3) && (l.items.length || l.subclass) ? '<button type="button" class="dz-mini" data-a="cmp" aria-expanded="false">Confronta</button>' : ''}
        <span class="sp"></span>${l.q ? `<a class="dz-mini" href="${esc(builderLink(l, '&vista=stat'))}" title="Cerca tra le tue armature un set con statistiche migliori">Ottimizza armatura</a><a class="dz-mini" href="${esc(builderLink(l))}">Modifica nel Builder</a>` : ''}
        <button type="button" class="dz-mini" data-a="edit">Modifica</button><button type="button" class="dz-mini" data-a="dup">Duplica</button>${l.q ? '<button type="button" class="dz-mini" data-a="copyedit">Copia e modifica</button>' : ''}
        <button type="button" class="dz-mini danger" data-a="del">Elimina</button></footer>
      <div class="dz-out"></div></article>`;
  };
  // Le sei statistiche: armature, più mod da +10 e frammenti. La barra arriva a 200, il massimo del gioco.
  const statStrip = (l) => {
    const t = l.totals;
    if (!t) return '';
    const sum = t.values.reduce((a, v) => a + v, 0);
    return `<div class="dz-stats" aria-label="Statistiche">${data.stats.map((st, i) => {
      const v = t.values[i], extra = v - t.armor[i];
      return `<span class="dz-st" title="${esc(st.name)}: ${t.armor[i]} dalle armature${extra ? `, ${extra > 0 ? '+' : ''}${extra} da mod e frammenti` : ''}">
        <img src="${img(st.icon)}" alt="${esc(st.name)}"><b>${v}</b><i style="--p:${Math.max(0, Math.min(v, 200)) / 2}%"></i></span>`;
    }).join('')}<span class="dz-tot"><b>${sum}</b><small>totale${t.pieces < 5 ? ` · ${t.pieces} di 5 pezzi` : ''}</small></span></div>`;
  };
  const mineList = () => {
    const base = data.saved.filter(matches), list = base.filter(l => !issue || ISSUES.find(x => x[0] === issue)[2](l)).sort(SORTS[sort][1]);
    // Gruppi per #hashtag nel nome o nelle note, come DIM; le altre in fondo.
    const groups = new Map();
    for (const l of list) { const t = tagOf(l); groups.set(t, [...(groups.get(t) || []), l]); }
    const ordered = [...groups].sort((a, b) => (a[0] === '') - (b[0] === '') || a[0].localeCompare(b[0]));
    const analysis = `<div class="dz-issues">${ISSUES.map(([k, label, f]) => { const n = base.filter(l => f(l)).length; return n || issue === k ? `<button type="button" class="dz-issue" data-issue="${k}" aria-pressed="${issue === k}">⚠ ${label} (${n})</button>` : ''; }).join('')}
      <small class="muted">${base.length === 1 ? 'Analizzata 1 dotazione' : `Analizzate ${base.length} dotazioni`}. Usa un #hashtag nel nome o nelle note per raggrupparle.</small>
      <span class="sp"></span><label class="dz-sort">Ordina per <select id="loSort">${Object.entries(SORTS).map(([k, [l]]) => `<option value="${k}" ${k === sort ? 'selected' : ''}>${l}</option>`).join('')}</select></label></div>`;
    const chips = [['mine', esc(name(char))], ['all', 'Tutte'], ...[0, 1, 2].filter(c => c !== char.classType).map(c => [String(c), CLASSES[c]])];
    return `<section class="dz-mine" aria-labelledby="loMineT">
      <div class="dz-bar"><h2 id="loMineT">Le mie dotazioni <small>${data.saved.length}</small></h2>
        <input type="search" id="loFind" placeholder="Cerca per nome, pezzo, mod o nota" value="${esc(q)}" aria-label="Cerca tra le dotazioni">
        ${chips.map(([k, l]) => `<button type="button" class="dz-chip" data-cls="${k}" aria-pressed="${cls === k}">${l}</button>`).join('')}
        <span class="sp"></span><a class="dz-btn ghost" href="#/b?c=${char.classType}">Crea nel Builder</a><button type="button" class="dz-btn" id="loSnap">Salva quello che indosso</button></div>
      <p class="dz-msg" id="loMsg" aria-live="polite"></p>
      ${analysis}
      ${list.length ? ordered.map(([t, ls]) => `${t || ordered.length > 1 ? `<h3 class="dz-tag">${t ? `#${esc(t)}` : 'Senza hashtag'} <small>${ls.length}</small></h3>` : ''}<div class="dz-grid">${ls.map(card).join('')}</div>`).join('') : `<div class="dz-empty">${data.saved.length ? 'Nessuna dotazione corrisponde.' : `Non hai ancora dotazioni salvate. Premi <b>Salva quello che indosso</b>, copia uno slot del gioco o salvane una dal Builder.`}</div>`}</section>`;
  };

  // ---------- disegno e comandi ----------
  const draw = () => {
    $app.innerHTML = `<div class="dz">${hero()}${game()}${mineList()}</div>`;
    const root = $app.querySelector('.dz');
    root.onclick = onClick; root.oninput = onInput;
    const keepFocus = document.activeElement?.id;
    if (keepFocus) document.getElementById(keepFocus)?.focus();
  };
  const reload = async (msg) => {
    data = await api('me/loadouts?refresh=1');
    char = data.characters.find(c => c.id === char.id) || data.characters[0];
    draw();
    if (msg) say(msg, true);
  };
  const say = (text, ok, id = 'loMsg') => { const p = document.getElementById(id); if (p) { p.textContent = text; p.className = `dz-msg ${ok ? 'ok' : 'no'}`; } };
  const act = async (body) => {
    const res = await postJson('me/loadouts', body), out = await res.json();
    if (!res.ok) throw new Error(out.error);
    return out;
  };
  async function onClick(e) {
    const t = e.target.closest('button');
    if (!t) return;
    if (t.dataset.char) { char = data.characters.find(c => c.id === t.dataset.char); slot = 0; picking = false; pick = {}; history.replaceState(null, '', `#/dotazioni?c=${char.id}`); return draw(); }
    if (t.dataset.slot) { slot = Number(t.dataset.slot); picking = false; pick = {}; return draw(); }
    if (t.dataset.cls) { cls = t.dataset.cls; return draw(); }
    if (t.dataset.issue) { issue = issue === t.dataset.issue ? '' : t.dataset.issue; return draw(); }
    if (t.dataset.pk) { pick[t.dataset.pk] = t.dataset.h; t.parentElement.querySelectorAll('.dz-sw').forEach(b => b.setAttribute('aria-pressed', b === t)); return; }
    if (t.dataset.g) {
      const g = t.dataset.g;
      if (g === 'pick') { picking = true; return draw(); }
      if (g === 'cancel') { picking = false; pick = {}; return draw(); }
      t.disabled = true;
      try {
        if (g === 'copy') { await act({ action: 'copy-game', character: char.id, index: slot }); return reload('Slot copiato tra le tue dotazioni.'); }
        if (g === 'equip') { const r = await act({ action: 'game-equip', character: char.id, index: slot }); return say(r.demo ? 'Profilo di prova: in gioco non è cambiato niente.' : 'Fatto: il gioco sta equipaggiando lo slot.', true, 'loGameMsg'); }
        if (g === 'save') {
          pick.nameHash = document.getElementById('loPickName').value;
          await act({ action: 'game-save', character: char.id, index: slot, ...pick });
          picking = false; pick = {};
          return reload();
        }
      } catch (err) { say(err.message, false, 'loGameMsg'); t.disabled = false; }
      return;
    }
    if (t.id === 'loUndo') return equipFlow(document.getElementById('loUndoOut'), { character: char.id, undo: true }, UNDO);
    if (t.id === 'loImport') {
      t.disabled = true;
      try { const r = await act({ action: 'import', builds: localBuilds() }); clearLocal(); return reload(`${many(r.imported, 'build portata', 'build portate')} tra le dotazioni.`); }
      catch (err) { say(err.message, false); t.disabled = false; }
      return;
    }
    if (t.id === 'loSnap') {
      t.disabled = true;
      try { await act({ action: 'snapshot', character: char.id, name: `${name(char)} · ${new Date().toLocaleDateString('it-IT', { day: 'numeric', month: 'long' })}` }); return reload('Salvata: rinominala con Modifica.'); }
      catch (err) { say(err.message, false); t.disabled = false; }
      return;
    }
    const cardEl = t.closest('.dz-card');
    if (!cardEl || !t.dataset.a) return;
    const l = data.saved.find(x => x.id === cardEl.dataset.id), out = cardEl.querySelector('.dz-out');
    try {
      switch (t.dataset.a) {
        case 'equip': {
          const who = cardEl.querySelector('[data-who]')?.value || data.characters.find(c => c.classType === l.classType || l.classType === 3)?.id;
          return equipFlow(out, { character: who, items: l.items.filter(i => !i.missing).map(i => i.id), subclass: l.subclassRaw || null,
            armorMods: l.armorMods || {}, mods: l.mods || [], tuning: {} });
        }
        case 'edit':
          out.innerHTML = `<form class="dz-edit"><input name="name" value="${esc(l.name)}" maxlength="60" aria-label="Nome" required>
            <textarea name="notes" maxlength="1000" placeholder="Note: per cosa la usi, cosa ricordarti…" aria-label="Note">${esc(l.notes || '')}</textarea>
            <div class="dz-acts"><button class="dz-btn">Salva</button><button type="button" class="dz-mini" data-a="close">Annulla</button></div></form>`;
          out.querySelector('input').focus();
          out.querySelector('form').onsubmit = async (ev) => {
            ev.preventDefault();
            await act({ action: 'rename', id: l.id, name: ev.target.name.value, notes: ev.target.notes.value });
            reload('Dotazione aggiornata.');
          };
          return;
        case 'close': out.innerHTML = ''; return;
        case 'cmp': {
          const open = t.getAttribute('aria-expanded') !== 'true';
          t.setAttribute('aria-expanded', String(open));
          out.innerHTML = open ? table(l) : '';
          return;
        }
        case 'dup': await act({ action: 'duplicate', id: l.id }); return reload('Copia creata.');
        case 'copyedit': { const { saved } = await act({ action: 'duplicate', id: l.id }); location.hash = builderLink({ ...saved, q: l.q }); return; }
        case 'del':
          if (t.dataset.sure !== '1') { t.dataset.sure = '1'; t.textContent = 'Sicuro? Elimina'; return; }
          await act({ action: 'delete', id: l.id }); return reload('Dotazione eliminata.');
      }
    } catch (err) { out.innerHTML = `<div class="error">${esc(err.message)}</div>`; }
  }
  function onInput(e) {
    if (e.target.id === 'loSort') { sort = e.target.value; return draw(); }
    if (e.target.id !== 'loFind') return;
    q = e.target.value.trim().toLowerCase();
    const grid = $app.querySelector('.dz-mine');
    grid.outerHTML = mineList();
    const f = document.getElementById('loFind'); f.focus(); f.setSelectionRange(f.value.length, f.value.length);
  }
  draw();
}
