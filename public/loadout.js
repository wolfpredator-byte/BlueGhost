// Loadout (#/me/loadout): le dotazioni del gioco e le build salvate sull'account, confrontate con quello che il personaggio ha addosso.
import { gradeBadge } from './roll-grade.js';

const SLOTS = [['subclass', 'Sottoclasse'], ['kinetic', 'Cinetica'], ['energy', 'Energia'], ['power', 'Potente'], ['helmet', 'Elmo'], ['arms', 'Braccia'],
  ['chest', 'Torso'], ['legs', 'Gambe'], ['classItem', 'Oggetto di classe']];
export const UNDO = { go: 'Torna a com\'era', busy: 'Sto rimettendo tutto…', done: 'Equipaggiamento di prima rimesso', same: 'Hai già addosso quello che avevi prima.' };
const many = (n, one, more) => `${n} ${n === 1 ? one : more}`;

// Build salvata: dal suo indirizzo a pezzi e richiesta per equipaggiarla.
export function fromQuery(b) {
  const q = new URLSearchParams(b.q);
  const parts = (k) => (q.get(k) || '').split(',').filter(Boolean).map(x => x.split(':'));
  const perSlot = (k, sep) => Object.fromEntries(SLOTS.slice(4).map(([s], i) => [s, (q.get(k) || '').split(sep)[i] || '']));
  const plugs = parts('p').map(([i, hs]) => ({ i: Number(i), hashes: (hs || '').split('.').filter(Boolean) }));
  return {
    cls: Number(q.get('c')), sub: q.get('s') || '', plugs, ids: b.items?.length ? b.items : (q.get('a') || '').split('.').filter(Boolean),
    request: {
      mods: (q.get('m') || '').split('.').filter(Boolean).map(Number),
      armorMods: Object.fromEntries(Object.entries(perSlot('d', '-')).map(([s, v]) => [s, v.split('.').filter(Boolean)])),
      tuning: Object.fromEntries(Object.entries(perSlot('k', '.')).filter(([, v]) => v && v !== '0')),
      guns: parts('g').map(([hash, ps]) => ({ hash, perks: (ps || '').split('.').filter(Boolean) })),
      subclass: q.get('s') ? { hash: q.get('s'), plugs } : null,
    },
  };
}

export function viewLoadouts(p, params, { $app, api, esc, img, builderLinkFor, builds, changeBuilds, localBuilds, clearLocal, equipFlow, reload, stale }) {
  const c = p.characters.find(x => x.id === params.get('p')) || p.characters[0];
  if (!c) { $app.innerHTML = '<div class="empty">Nessun personaggio su questo account.</div>'; return; }
  const worn = new Map([c.subclass, ...c.weapons, ...c.armor].filter(Boolean).map(it => [it.slot, it]));
  const mine = new Map([...p.vault, ...p.characters.flatMap(x => [x.subclass, ...x.weapons, ...x.armor, ...x.carried])].filter(it => it?.instanceId).map(it => [it.instanceId, it]));
  const local = localBuilds();

  // Righe del confronto: cosa vuole il loadout, cosa c'è addosso, cosa cambia.
  const compare = (ids, diffs = {}, extra = null) => {
    const want = new Map();
    let lost = 0;
    for (const id of ids) { const it = mine.get(id); if (!it) lost++; else if (SLOTS.some(([s]) => s === it.slot)) want.set(it.slot, it); }
    if (extra) want.set('subclass', extra);
    const rows = SLOTS.filter(([s]) => want.has(s)).map(([s, label]) => {
      const it = want.get(s), now = worn.get(s), on = s === 'subclass' ? it.hash === now?.hash : it.instanceId === now?.instanceId;
      const note = on ? it.note || (diffs[it.instanceId] || []).map(d => `${d.now || 'vuoto'} → ${d.name}`).join(', ') : '';
      return { s, label, it, now, on, note };
    });
    return { rows, lost, same: !lost && rows.length > 0 && rows.every(r => r.on && !r.note) };
  };
  const status = (r) => {
    if (r.same) return '<span class="lo-st on">Addosso</span>';
    if (!r.rows.length) return `<span class="lo-st">${r.lost ? 'I pezzi non sono più tra i tuoi oggetti' : 'Senza pezzi scelti'}</span>`;
    const on = r.rows.filter(x => x.on).length, notes = r.rows.filter(x => x.note).length;
    return `<span class="lo-st">${[`${on} su ${r.rows.length + r.lost} addosso`, notes && `${many(notes, 'pezzo', 'pezzi')} con scelte diverse`, r.lost && many(r.lost, 'pezzo mancante', 'pezzi mancanti')].filter(Boolean).join(' · ')}</span>`;
  };
  const strip = (r) => `<div class="lo-strip">${r.rows.map(x => `<span class="lo-i${x.on ? ' on' : ''}${x.it.tierType === 6 ? ' exo' : ''}" title="${esc(`${x.label}: ${x.it.name}${x.on ? ' (addosso)' : ''}`)}"><img src="${img(x.it.icon)}" alt="" loading="lazy">${gradeBadge(x.it.grade, esc)}</span>`).join('')}</div>`;
  const cell = (it) => it ? `<span class="lo-c"><img src="${img(it.icon)}" alt="" loading="lazy">${esc(it.name)}${gradeBadge(it.grade, esc)}${it.power && it.itemType !== 16 ? ` <small>◆ ${it.power}</small>` : ''}</span>` : '<span class="lo-c">—</span>';
  const table = (r) => `<div class="lo-tw"><table class="lo-t"><thead><tr><th>Slot</th><th>Nel loadout</th><th>Addosso</th></tr></thead><tbody>${r.rows.map(x =>
    `<tr class="${x.on && !x.note ? 'on' : ''}"><th>${x.label}</th><td>${cell(x.it)}${x.note ? `<small class="lo-n">${esc(x.note)}</small>` : ''}</td><td>${x.on ? 'Lo stesso' : cell(x.now)}</td></tr>`).join('')}</tbody></table></div>
    ${r.lost ? `<p class="lo-n">${many(r.lost, 'pezzo non è', 'pezzi non sono')} più tra i tuoi oggetti.</p>` : ''}`;

  // Dotazioni del gioco.
  const games = (c.loadouts || []).map(l => {
    const over = Object.fromEntries(l.items.filter(x => x.diff).map(x => [x.id, x]));
    return { ...l, r: compare(l.items.map(x => x.id), Object.fromEntries(Object.entries(over).map(([k, v]) => [k, v.diff]))), over };
  });
  const gameLink = (g) => {
    const items = g.items.map(x => { const it = mine.get(x.id), o = g.over[x.id]; return it && (o ? { ...it, plugs: o.plugs || it.plugs, perks: o.perks || it.perks, mods: o.mods || it.mods } : it); }).filter(Boolean);
    const of = (list) => list.map(([s]) => items.find(it => it.slot === s)).filter(Boolean);
    return builderLinkFor({ classType: c.classType, subclass: items.find(it => it.slot === 'subclass'), weapons: of(SLOTS.slice(1, 4)), armor: of(SLOTS.slice(4)) });
  };
  const badge = (g) => `<span class="lo-b"${g.color ? ` style="background-image:url('${img(g.color)}')"` : ''}>${g.icon ? `<img src="${img(g.icon)}" alt="">` : g.index + 1}</span>`;
  const gameCard = (g, i) => g.items.length ? `<article class="lo-card" data-g="${i}"><header>${badge(g)}<div><h3>${esc(g.name)}</h3><small>Slot ${g.index + 1}</small></div>${status(g.r)}</header>
      ${strip(g.r)}<div class="lo-a"><button type="button" class="vx-chip" data-do="cmp" aria-expanded="false">Confronta</button>${g.r.same ? '' : '<button type="button" class="vx-chip" data-do="use">Equipaggia</button>'}
      <a class="vx-chip" href="${gameLink(g)}">Apri nel builder</a><button type="button" class="vx-chip" data-do="snap">Sostituisci</button></div><div class="lo-out"></div></article>`
    : `<article class="lo-card none" data-g="${i}"><header><span class="lo-b">${g.index + 1}</span><div><h3>Slot libero</h3></div></header>
      <div class="lo-a"><button type="button" class="vx-chip" data-do="snap">Salva qui quello che ho addosso</button></div><div class="lo-out"></div></article>`;

  // Build salvate, solo della classe di questo personaggio.
  const saved = builds.map(b => {
    const f = fromQuery(b), known = [c.subclass, ...c.carried].find(it => it?.slot === 'subclass' && it.hash === f.sub);
    const have = new Set((c.subclass?.plugs || []).map(x => x.hash)), miss = f.plugs.flatMap(x => x.hashes).filter(h => !have.has(h)).length;
    const sub = known && { ...known, note: miss ? `${many(miss, 'scelta diversa', 'scelte diverse')} tra super, abilità, aspetti e frammenti` : '' };
    const r = compare(f.ids, {}, sub);
    if (f.sub && !known) r.same = false;
    return { ...b, f, r };
  });
  const here = saved.filter(b => b.f.cls === c.classType), others = saved.length - here.length;
  const buildCard = (b) => `<article class="lo-card" data-b="${b.id}"><header><div><h3>${esc(b.name)}</h3><small>${esc(b.info)}</small></div>${status(b.r)}</header>
    ${strip(b.r)}<div class="lo-a">${b.r.rows.length ? '<button type="button" class="vx-chip" data-do="cmp" aria-expanded="false">Confronta</button><button type="button" class="vx-chip" data-do="use">Equipaggia</button>' : ''}
    <a class="vx-chip" href="#/b?${esc(b.q)}">Apri nel builder</a><button type="button" class="vx-chip" data-do="del">Elimina</button></div><div class="lo-out"></div></article>`;

  $app.innerHTML = `<div class="vx lo">
    <header class="vx-head"><div><p class="vx-eye">${esc(p.name || 'Il tuo arsenale')}</p><h1>Loadout</h1></div>
      <div class="vx-headr">${p.demo ? '<p class="vx-sum"><span class="vx-demo">profilo di prova</span></p>' : ''}
        <nav class="vx-nav"><a href="#/me">Personaggi</a><a href="#/me/companion">Companion</a><a href="#/me/deposito">Tutti gli oggetti</a><a href="#/me/pulizia">Pulizia</a><a href="#/me/loadout" class="on">Loadout</a><button type="button" class="vx-refresh">Aggiorna</button></nav></div></header>
    <div class="vx-chips">${p.characters.map(x => `<a class="vx-chip${x === c ? ' on' : ''}" href="#/me/loadout?p=${x.id}">${esc(x.className)} <small>◆ ${x.light}</small></a>`).join('')}</div>
    ${p.undo?.[c.id] ? `<p class="lo-imp"><button type="button" class="vx-chip" data-undo>Torna a com'era</button> <span class="lo-n">L'equipaggiamento di prima del cambio del ${new Date(p.undo[c.id]).toLocaleString('it-IT', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}.</span></p><div data-undo-out></div>` : ''}
    <h2>Build salvate <small>${here.length}</small></h2>
    ${local.length ? `<p class="lo-imp">${many(local.length, 'build è salvata', 'build sono salvate')} solo in questo browser. <button type="button" class="vx-chip" data-import>${local.length === 1 ? 'Portala' : 'Portale'} sul mio account</button></p>` : ''}
    <div class="lo-msg" aria-live="polite"></div>
    ${here.length ? `<div class="lo-grid">${here.map(buildCard).join('')}</div>` : `<p class="vx-none">Nessuna build salvata per questa classe. <a href="${builderLinkFor(c)}"><u>Parti da quello che hai addosso</u></a> e salvala dal builder.</p>`}
    ${others ? `<p class="lo-n">${many(others, 'altra build è', 'altre build sono')} di un'altra classe.</p>` : ''}
    <h2>Dotazioni del gioco <small>${games.filter(g => g.items.length).length} su ${games.length}</small></h2>
    ${games.length ? `<div class="lo-grid">${games.map(gameCard).join('')}</div>` : '<p class="vx-none">Bungie non mostra dotazioni per questo personaggio: si sbloccano in gioco salendo di Rango Guardiano.</p>'}
  </div>`;

  const root = $app.querySelector('.lo'), msg = root.querySelector('.lo-msg');
  root.querySelector('.vx-refresh').onclick = () => reload(true);
  const change = async (body) => {
    try { await changeBuilds(body); return true; } catch (e) { msg.innerHTML = `<p class="error">${esc(e.message)}</p>`; msg.scrollIntoView({ block: 'center' }); return false; }
  };
  const imp = root.querySelector('[data-import]');
  if (imp) imp.onclick = async () => { imp.disabled = true; if (await change({ op: 'import', builds: local })) { clearLocal(); reload(); } else imp.disabled = false; };

  const undo = root.querySelector('[data-undo]');
  if (undo) undo.onclick = () => equipFlow(root.querySelector('[data-undo-out]'), { character: c.id, undo: true }, UNDO);

  // Salvare in uno slot del gioco: prima si scelgono nome, icona e colore, poi si conferma.
  const snapForm = async (g, out) => {
    const looks = await api('loadout-looks');
    if (stale()) return;
    const pick = (key, list, i) => `<fieldset class="lo-pick ${key}"><legend>${key === 'icon' ? 'Icona' : 'Colore'}</legend>${list.map((x, n) => `<label><input type="radio" name="${key}" value="${x.hash}"${(list.some(y => y.hash === g.hashes[i]) ? x.hash === g.hashes[i] : !n) ? ' checked' : ''}><img src="${img(x.v)}" alt="${key === 'icon' ? 'Icona' : 'Colore'} ${n + 1}" loading="lazy"></label>`).join('')}</fieldset>`;
    out.innerHTML = `<form class="lo-form"><label>Nome <select name="name">${looks.names.map(x => `<option value="${x.hash}"${x.hash === g.hashes[0] ? ' selected' : ''}>${esc(x.v)}</option>`).join('')}</select></label>
      ${pick('icon', looks.icons, 1)}${pick('color', looks.colors, 2)}<button class="btn">Continua</button></form><div></div>`;
    out.querySelector('form').onsubmit = (e) => {
      e.preventDefault();
      const f = e.target;
      equipFlow(f.nextElementSibling, { character: c.id, snapshot: { index: g.index, hashes: [f.name.value || f.elements.name.value, f.elements.icon.value, f.elements.color.value] } },
        { go: 'Salva nel gioco', busy: 'Sto salvando…', done: 'Dotazione salvata', same: 'Questo slot contiene già quello che hai addosso.', note: g.items.length ? 'La dotazione che c\'era nello slot va persa.' : '' });
    };
  };
  root.querySelectorAll('.lo-card').forEach(card => {
    const g = card.dataset.g != null ? games[card.dataset.g] : null, b = g ? null : saved.find(x => x.id === card.dataset.b), out = card.querySelector('.lo-out');
    let open = '';
    card.querySelectorAll('[data-do]').forEach(btn => btn.onclick = async () => {
      const what = btn.dataset.do;
      card.querySelector('[data-do="cmp"]')?.setAttribute('aria-expanded', String(what === 'cmp' && open !== what));
      if (open === what && what !== 'del') { open = ''; out.innerHTML = ''; return; }
      open = what;
      if (what === 'cmp') out.innerHTML = table((g || b).r);
      else if (what === 'use') equipFlow(out, g ? { character: c.id, loadout: g.index } : { character: c.id, items: b.f.ids, ...b.f.request }, { same: 'Hai già addosso tutto: non c\'è niente da cambiare.' });
      else if (what === 'snap') { try { await snapForm(g, out); } catch (e) { out.innerHTML = `<div class="error">${esc(e.message)}</div>`; } }
      else {
        out.innerHTML = `<p>Eliminare "${esc(b.name)}" dal tuo account? Non si può annullare.</p><p><button type="button" class="btn" data-yes>Elimina</button> <button type="button" class="btn" data-no>Annulla</button></p>`;
        out.querySelector('[data-no]').onclick = () => { out.innerHTML = ''; };
        out.querySelector('[data-yes]').onclick = async (e) => { e.target.disabled = true; if (await change({ op: 'delete', id: b.id })) reload(); };
      }
    });
  });
}
