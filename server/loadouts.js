// Dotazioni (loadout): quelle salvate sul sito, legate all'account Bungie, e i 10 slot di ogni personaggio nel gioco.
// Le dotazioni del sito stanno in loadouts.json (cartella che sopravvive ai riavvii), una lista per account.
// Dell'account si tiene solo un'impronta: il file non dice di chi sono.
// Una dotazione: { id, name, notes, classType, items: [{ id, hash }], subclass: { hash, plugs: [{ i, hashes }] } | null,
//   armorMods: { helmet: [hash], … }, mods: [indice statistica], q: indirizzo del builder (se viene da lì), created, updated }
import { activeStats } from './db.js';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { config } from './config.js';
import { bungie } from './auth.js';
import { BUCKETS, SLOT_OF, ARMOR_STATS, buildPlayer } from './player.js';
import { MOD_CATEGORY } from './builder.js';

const ITEM = 'DestinyInventoryItemDefinition';
const FILE = path.join(config.persistDir, 'loadouts.json');
const MAX = 200; // dotazioni per account
const GENERAL_MOD = 'enhancements.v2_general';
const STAT_MODS = [4183296050, 1180408010, 4204488676, 1435557120, 2724608735, 4287799666];
const SLOTS = ['subclass', 'kinetic', 'energy', 'power', 'helmet', 'arms', 'chest', 'legs', 'classItem'];

let all = null;
const load = () => all ??= (() => { try { return JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch { return {}; } })();
function persist() {
  fs.mkdirSync(config.persistDir, { recursive: true });
  fs.writeFileSync(`${FILE}.tmp`, JSON.stringify(all));
  fs.renameSync(`${FILE}.tmp`, FILE);
}
export const accountKey = (session) => session ? crypto.createHash('sha256').update(`dotazioni ${session.membership?.membershipId}`).digest('hex').slice(0, 32) : 'demo';
const listOf = (key) => load()[key] || [];

// ---------- lettura del profilo ----------

function where(raw) {
  const loc = new Map();
  for (const it of raw.profileInventory?.data?.items || []) if (it.itemInstanceId) loc.set(it.itemInstanceId, { it, where: 'vault' });
  for (const id of Object.keys(raw.characters?.data || {})) {
    for (const it of raw.characterInventories?.data?.[id]?.items || []) if (it.itemInstanceId) loc.set(it.itemInstanceId, { it, where: id });
    for (const it of raw.characterEquipment?.data?.[id]?.items || []) if (it.itemInstanceId) loc.set(it.itemInstanceId, { it, where: id, equipped: true });
  }
  return loc;
}

function itemView(store, hash, extra = {}) {
  const d = store.getDef(ITEM, hash >>> 0);
  if (!d) return null;
  return { hash: String(hash >>> 0), name: d.displayProperties?.name || '', icon: d.displayProperties?.icon || '', tier: d.inventory?.tierType || 0,
    type: d.itemTypeDisplayName || '', slot: SLOT_OF[d.inventory?.bucketTypeHash] || null, classType: d.classType ?? 3,
    watermark: d.iconWatermark || '', ...extra };
}
const plugView = (store, h) => { const d = store.getDef(ITEM, h >>> 0); return d?.displayProperties?.name ? { hash: String(h >>> 0), name: d.displayProperties.name, icon: d.displayProperties.icon || '', cat: d.plug?.plugCategoryIdentifier || '' } : null; };

// Statistiche di base di ogni armatura posseduta (senza mod), per instanceId: le calcola già la pagina del giocatore.
function armorBase(store, raw) {
  const p = buildPlayer(store, raw), out = new Map();
  for (const it of [...(p.vault || []), ...(p.characters || []).flatMap(c => [...(c.armor || []), ...(c.carried || [])])]) if (it.instanceId && it.base) out.set(it.instanceId, it.base);
  return out;
}
const statInfo = (store) => ARMOR_STATS.map(h => { const d = store.getDef('DestinyStatDefinition', h); return { hash: String(h), name: d?.displayProperties?.name || '', icon: d?.displayProperties?.icon || '' }; });

// Totali delle sei statistiche, come in DIM: armature + mod da +10 + frammenti della sottoclasse.
function totals(store, l, base) {
  const armor = (l.items || []).map(i => base.get(i.id)).filter(Boolean);
  if (!armor.length) return null;
  const t = ARMOR_STATS.map((_, i) => armor.reduce((a, b) => a + (b[i] || 0), 0));
  const armorOnly = [...t];
  for (const m of l.mods || []) t[m] += 10;
  for (const h of (l.subclass?.plugs || []).flatMap(p => p.hashes)) {
    for (const inv of activeStats(store.getDef(ITEM, Number(h) >>> 0), l.classType)) {
      const i = ARMOR_STATS.indexOf(inv.statTypeHash >>> 0);
      if (i >= 0) t[i] += inv.value;
    }
  }
  return { values: t, armor: armorOnly, pieces: armor.length };
}

// Problemi di una dotazione, come l'analisi di DIM: pezzi che non hai più, mod che il gioco non accetta più in quello slot,
// armature con meno energia di quella che chiedono le mod.
function issuesOf(store, raw, l, items) {
  const inst = raw.itemComponents?.instances?.data || {};
  const missing = items.filter(i => i.missing).length;
  let obsolete = 0;
  const upgrade = [];
  for (const [slot, hashes] of Object.entries(l.armorMods || {})) {
    let cost = 0;
    for (const h of hashes) {
      const d = store.getDef(ITEM, Number(h) >>> 0);
      if (!d?.displayProperties?.name || d.plug?.plugCategoryIdentifier !== MOD_CATEGORY[slot]) obsolete++;
      cost += d?.plug?.energyCost?.energyCost || 0;
    }
    const piece = items.find(i => i.slot === slot && !i.missing);
    const cap = piece && inst[piece.id]?.energy?.energyCapacity;
    if (piece && cap != null && cap < cost) upgrade.push(piece.name);
  }
  return { missing, obsolete, upgrade };
}

// Una dotazione pronta per la pagina: ogni pezzo con nome, icona e dove si trova adesso.
function resolve(store, raw, l, base = armorBase(store, raw), grades = new Map()) {
  const loc = where(raw);
  const items = (l.items || []).map(x => {
    const at = loc.get(x.id);
    return itemView(store, at?.it.itemHash ?? x.hash, { id: x.id, where: at ? at.where : null, equipped: !!at?.equipped, missing: !at, grade: grades.get(x.id) || null });
  }).filter(Boolean);
  const subclass = l.subclass ? itemView(store, l.subclass.hash, {
    plugs: l.subclass.plugs.flatMap(p => p.hashes).map(h => plugView(store, h)).filter(p => p && !/vuot|empty/i.test(p.name)),
  }) : null;
  const mods = Object.values(l.armorMods || {}).flat().map(h => plugView(store, h)).filter(Boolean);
  const stats = (l.mods || []).map(i => plugView(store, STAT_MODS[i])).filter(Boolean);
  return { ...l, items, subclass, subclassRaw: l.subclass, modList: [...stats, ...mods], totals: totals(store, l, base), issues: issuesOf(store, raw, l, items) };
}

// Quello che un personaggio ha addosso adesso, nella forma di una dotazione.
export function snapshot(store, raw, charId) {
  const char = raw.characters?.data?.[charId];
  if (!char) throw Object.assign(new Error('Personaggio non trovato'), { status: 400 });
  const sockets = raw.itemComponents?.sockets?.data || {};
  const equipped = raw.characterEquipment?.data?.[charId]?.items || [];
  const items = [], armorMods = {}, mods = [];
  let subclass = null, subPlugs = [];
  for (const it of equipped) {
    const slot = SLOT_OF[it.bucketHash];
    if (!SLOTS.includes(slot) || !it.itemInstanceId) continue;
    const plugs = (sockets[it.itemInstanceId]?.sockets || []).map(s => (s.plugHash || 0) >>> 0);
    if (slot === 'subclass') {
      // Un gruppo di alloggiamenti per volta, come li chiede l'equipaggiamento (super, abilità, aspetti, frammenti).
      const groups = (store.item(it.itemHash >>> 0)?.sockets || []).flatMap(c => c.sockets).map(s => s.indexes || [s.index]);
      subPlugs = plugs;
      subclass = { hash: String(it.itemHash >>> 0), plugs: groups.map(idx => ({ i: idx[0], hashes: idx.map(i => plugs[i]).filter(Boolean).map(String) })).filter(p => p.hashes.length) };
      continue;
    }
    items.push({ id: it.itemInstanceId, hash: String(it.itemHash >>> 0) });
    if (MOD_CATEGORY[slot]) {
      const cat = (h) => store.getDef(ITEM, h)?.plug?.plugCategoryIdentifier;
      armorMods[slot] = plugs.filter(h => h && cat(h) === MOD_CATEGORY[slot] && !/vuot|empty|bloccat/i.test(store.getDef(ITEM, h)?.displayProperties?.name || '')).map(String);
      const stat = STAT_MODS.indexOf(plugs.find(h => h && cat(h) === GENERAL_MOD));
      if (stat >= 0) mods.push(stat);
    }
  }
  const l = { classType: char.classType, items, subclass, armorMods, mods };
  return { ...l, q: builderQuery(store, l, subPlugs) };
}

// Indirizzo del builder per una dotazione: classe, sottoclasse con i plug (indice:hash), esotiche, altre armi, mod e pezzi posseduti.
function builderQuery(store, l, subPlugs) {
  const q = new URLSearchParams({ c: String(l.classType) });
  if (l.subclass) {
    q.set('s', l.subclass.hash);
    const p = (subPlugs || []).map((h, i) => [i, h]).filter(([, h]) => h).map(([i, h]) => `${i}:${h >>> 0}`);
    if (p.length) q.set('p', p.join(','));
  }
  const defs = l.items.map(i => ({ ...i, d: store.getDef(ITEM, Number(i.hash) >>> 0) }));
  const isArmor = (x) => x.d?.itemType === 2, isGun = (x) => x.d?.itemType === 3, exo = (x) => x.d?.inventory?.tierType === 6;
  const xa = defs.find(x => isArmor(x) && exo(x)), xw = defs.find(x => isGun(x) && exo(x));
  if (xa) q.set('x', xa.hash);
  if (xw) q.set('w', xw.hash);
  const guns = defs.filter(x => isGun(x) && x !== xw).map(x => x.hash);
  if (guns.length) q.set('g', guns.join(','));
  const d = ['helmet', 'arms', 'chest', 'legs', 'classItem'].map(s => (l.armorMods?.[s] || []).join('.'));
  if (d.some(Boolean)) q.set('d', d.join('-'));
  if (l.items.length) q.set('a', l.items.map(i => i.id).join('.'));
  if (l.mods?.length) q.set('m', l.mods.join('.'));
  return q.toString();
}

// ---------- dotazioni del gioco ----------

const NAMES = 'DestinyLoadoutNameDefinition', COLORS = 'DestinyLoadoutColorDefinition', ICONS = 'DestinyLoadoutIconDefinition';
const constants = (store) => {
  const d = store.world.prepare('SELECT json FROM DestinyLoadoutConstantsDefinition').get();
  return d ? JSON.parse(typeof d.json === 'string' ? d.json : Buffer.from(d.json).toString('utf8')) : { loadoutCountPerCharacter: 10, loadoutNameHashes: [], loadoutColorHashes: [], loadoutIconHashes: [] };
};
export function gameChoices(store) {
  const c = constants(store);
  return {
    names: c.loadoutNameHashes.map(h => ({ hash: String(h >>> 0), name: store.getDef(NAMES, h)?.name || '' })).filter(x => x.name),
    colors: c.loadoutColorHashes.map(h => ({ hash: String(h >>> 0), image: store.getDef(COLORS, h)?.colorImagePath || '' })).filter(x => x.image),
    icons: c.loadoutIconHashes.map(h => ({ hash: String(h >>> 0), image: store.getDef(ICONS, h)?.iconImagePath || '' })).filter(x => x.image),
  };
}

// Il profilo di prova non ha dotazioni del gioco: se ne inventano due con quello che i personaggi hanno addosso.
const demoGame = new Map();
function demoLoadouts(store, raw, charId) {
  if (!demoGame.has(charId)) {
    const c = constants(store), eq = raw.characterEquipment?.data?.[charId]?.items || [];
    const slot = (n) => ({ nameHash: c.loadoutNameHashes[n], colorHash: c.loadoutColorHashes[n * 3 % c.loadoutColorHashes.length], iconHash: c.loadoutIconHashes[n * 5 % c.loadoutIconHashes.length],
      items: eq.filter(it => SLOTS.includes(SLOT_OF[it.bucketHash]) && it.itemInstanceId).map(it => ({ itemInstanceId: it.itemInstanceId, plugItemHashes: [] })) });
    const empty = { nameHash: 0, colorHash: 0, iconHash: 0, items: [] };
    demoGame.set(charId, Array.from({ length: c.loadoutCountPerCharacter || 10 }, (_, n) => n === 0 ? slot(2) : n === 1 ? { ...slot(7), items: slot(7).items.slice(0, 4) } : empty));
  }
  return demoGame.get(charId);
}

export function gameLoadouts(store, raw, charId, demo) {
  const list = raw.characterLoadouts?.data?.[charId]?.loadouts || (demo ? demoLoadouts(store, raw, charId) : []);
  const loc = where(raw);
  return list.map((g, index) => {
    const items = (g.items || []).filter(x => x.itemInstanceId && x.itemInstanceId !== '0').map(x => {
      const at = loc.get(x.itemInstanceId);
      return at && itemView(store, at.it.itemHash, { id: x.itemInstanceId, plugs: (x.plugItemHashes || []).filter(h => h && h !== 2166136261).map(String) });
    }).filter(Boolean);
    return { index, empty: !items.length, name: store.getDef(NAMES, g.nameHash)?.name || '', nameHash: String((g.nameHash || 0) >>> 0),
      color: store.getDef(COLORS, g.colorHash)?.colorImagePath || '', colorHash: String((g.colorHash || 0) >>> 0),
      icon: store.getDef(ICONS, g.iconHash)?.iconImagePath || '', iconHash: String((g.iconHash || 0) >>> 0), items };
  });
}

// Una dotazione del gioco copiata tra quelle del sito.
function fromGame(store, raw, charId, index, demo) {
  const g = gameLoadouts(store, raw, charId, demo)[index];
  if (!g || g.empty) throw Object.assign(new Error('Questo slot è vuoto'), { status: 400 });
  const sub = g.items.find(i => i.slot === 'subclass');
  let subclass = null;
  if (sub) {
    const groups = (store.item(Number(sub.hash))?.sockets || []).flatMap(c => c.sockets).map(s => s.indexes || [s.index]);
    subclass = { hash: sub.hash, plugs: groups.map(idx => ({ i: idx[0], hashes: idx.map(i => sub.plugs[i]).filter(Boolean) })).filter(p => p.hashes.length) };
  }
  const l = { name: g.name || `Dotazione ${index + 1}`, classType: raw.characters.data[charId].classType, subclass,
    items: g.items.filter(i => i.slot !== 'subclass').map(i => ({ id: i.id, hash: i.hash })), armorMods: {}, mods: [] };
  return { ...l, q: builderQuery(store, l, sub?.plugs.map(Number)) };
}

// ---------- API ----------

const id = (x) => /^\d{1,20}$/.test(String(x));
const clean = (b) => ({
  name: String(b.name || '').trim().slice(0, 60) || 'Senza nome',
  notes: String(b.notes || '').slice(0, 1000),
  classType: [0, 1, 2].includes(Number(b.classType)) ? Number(b.classType) : 3,
  items: (Array.isArray(b.items) ? b.items : []).filter(x => id(x?.id) && id(x?.hash)).slice(0, 8).map(x => ({ id: String(x.id), hash: String(x.hash) })),
  subclass: b.subclass && id(b.subclass.hash) ? { hash: String(b.subclass.hash), plugs: (Array.isArray(b.subclass.plugs) ? b.subclass.plugs : []).slice(0, 30)
    .map(p => ({ i: Number(p.i) || 0, hashes: (Array.isArray(p.hashes) ? p.hashes : []).filter(id).map(String).slice(0, 10) })) } : null,
  armorMods: Object.fromEntries(Object.keys(MOD_CATEGORY).map(k => [k, (Array.isArray(b.armorMods?.[k]) ? b.armorMods[k] : []).filter(id).map(String).slice(0, 3)])),
  mods: (Array.isArray(b.mods) ? b.mods : []).map(Number).filter(m => Number.isInteger(m) && m >= 0 && m < 6).slice(0, 5),
  q: typeof b.q === 'string' && b.q.length < 3000 ? b.q : '',
});

// Quello che il personaggio ha addosso, slot per slot, per il confronto con una dotazione.
function wornOf(store, raw, charId, grades) {
  const sockets = raw.itemComponents?.sockets?.data || {}, out = {};
  for (const it of raw.characterEquipment?.data?.[charId]?.items || []) {
    const slot = SLOT_OF[it.bucketHash];
    if (!SLOTS.includes(slot) || !it.itemInstanceId) continue;
    const v = itemView(store, it.itemHash, { id: it.itemInstanceId, grade: grades.get(it.itemInstanceId) || null });
    if (!v) continue;
    if (slot === 'subclass') v.plugs = (sockets[it.itemInstanceId]?.sockets || []).map(x => String((x.plugHash || 0) >>> 0)).filter(h => h !== '0');
    out[slot] = v;
  }
  return out;
}

// Una build salvata col vecchio sistema (indirizzo del builder + pezzi) diventa una dotazione.
function fromBuild(store, raw, b) {
  const q = new URLSearchParams(String(b.q || '').replace(/^\?/, '')), loc = where(raw);
  const ids = (Array.isArray(b.items) && b.items.length ? b.items : (q.get('a') || '').split('.')).map(String).filter(Boolean);
  const parts = (q.get('p') || '').split(',').filter(Boolean).map(x => x.split(':'));
  const d = (q.get('d') || '').split('-');
  return clean({
    name: b.name, notes: b.info, classType: q.get('c'), q: q.toString(),
    items: ids.map(id => loc.get(id)).filter(Boolean).map(at => ({ id: at.it.itemInstanceId, hash: String(at.it.itemHash >>> 0) })),
    subclass: q.get('s') ? { hash: q.get('s'), plugs: parts.map(([i, hs]) => ({ i: Number(i), hashes: (hs || '').split('.').filter(Boolean) })) } : null,
    armorMods: Object.fromEntries(['helmet', 'arms', 'chest', 'legs', 'classItem'].map((k, i) => [k, (d[i] || '').split('.').filter(Boolean)])),
    mods: (q.get('m') || '').split('.').filter(Boolean),
  });
}

// Le build salvate sull'account con la vecchia pagina Loadout entrano una volta sola tra le dotazioni.
export function adoptBuilds(store, raw, session, builds) {
  const key = accountKey(session), seen = new Set(load()[`${key}:adopted`] || []);
  const fresh = (builds || []).filter(b => b?.id && !seen.has(b.id));
  if (!fresh.length) return 0;
  const now = Date.now(), made = [];
  for (const b of fresh) { try { made.push({ id: crypto.randomUUID(), created: b.at || now, updated: b.at || now, ...fromBuild(store, raw, b) }); } catch { /* build non leggibile */ } }
  load()[key] = [...made, ...listOf(key)].slice(0, MAX);
  load()[`${key}:adopted`] = [...seen, ...fresh.map(b => b.id)];
  persist();
  return made.length;
}

export function loadoutsView(store, raw, session, demo, { grades = new Map(), undo = {} } = {}) {
  const chars = Object.values(raw.characters?.data || {}).sort((a, b) => String(b.dateLastPlayed).localeCompare(String(a.dateLastPlayed)));
  return {
    demo,
    characters: chars.map(c => ({ id: c.characterId, classType: c.classType, className: store.getDef('DestinyClassDefinition', c.classHash)?.displayProperties?.name || '',
      light: c.light, emblem: c.emblemBackgroundPath || '', emblemIcon: c.emblemPath || '', worn: wornOf(store, raw, c.characterId, grades), undo: undo[c.characterId] || 0 })),
    saved: (() => { const base = armorBase(store, raw); return listOf(accountKey(session)).map(l => resolve(store, raw, l, base, grades)); })(),
    stats: statInfo(store),
    game: Object.fromEntries(chars.map(c => [c.characterId, gameLoadouts(store, raw, c.characterId, demo)])),
    choices: gameChoices(store),
  };
}

// body.action: save (nuova o modifica), delete, snapshot (quello che ha addosso un personaggio), copy-game (slot del gioco → sito),
// game-equip e game-save (azioni di Bungie sugli slot del gioco).
export async function loadoutsAction(store, raw, session, demo, body) {
  const key = accountKey(session), list = [...listOf(key)];
  const keep = (next) => { load()[key] = next; persist(); };
  const add = (l) => {
    if (list.length >= MAX) throw Object.assign(new Error(`Hai già ${MAX} dotazioni: eliminane qualcuna`), { status: 400 });
    const now = Date.now(), made = { id: crypto.randomUUID(), created: now, updated: now, ...l };
    keep([made, ...list]);
    return made;
  };
  switch (body.action) {
    case 'save': {
      const l = clean(body.loadout || {});
      const i = list.findIndex(x => x.id === body.loadout?.id);
      if (i < 0) return { saved: add(l) };
      list[i] = { ...list[i], ...l, updated: Date.now() };
      keep(list);
      return { saved: list[i] };
    }
    case 'rename': {
      const i = list.findIndex(x => x.id === body.id);
      if (i < 0) throw Object.assign(new Error('Dotazione non trovata'), { status: 404 });
      list[i] = { ...list[i], name: String(body.name || '').trim().slice(0, 60) || list[i].name, notes: String(body.notes ?? list[i].notes ?? '').slice(0, 1000), updated: Date.now() };
      keep(list);
      return { saved: list[i] };
    }
    case 'duplicate': {
      const l = list.find(x => x.id === body.id);
      if (!l) throw Object.assign(new Error('Dotazione non trovata'), { status: 404 });
      return { saved: add({ ...clean(l), name: `${l.name} (copia)`.slice(0, 60) }) };
    }
    case 'delete': keep(list.filter(x => x.id !== body.id)); return { ok: true };
    case 'import': {
      const add2 = (Array.isArray(body.builds) ? body.builds : []).slice(0, MAX).map(b => { try { return fromBuild(store, raw, b); } catch { return null; } })
        .filter(l => l && !list.some(x => x.name === l.name && x.q === l.q));
      if (list.length + add2.length > MAX) throw Object.assign(new Error(`Hai già ${MAX} dotazioni: eliminane qualcuna`), { status: 400 });
      const now = Date.now();
      keep([...add2.map(l => ({ id: crypto.randomUUID(), created: now, updated: now, ...l })), ...list]);
      return { imported: add2.length };
    }
    case 'peek': return { equipped: snapshot(store, raw, String(body.character)) }; // solo lettura, per il builder
    case 'snapshot': return { saved: add({ ...clean({ name: body.name }), ...snapshot(store, raw, String(body.character)) }) };
    case 'copy-game': return { saved: add({ ...clean({}), ...fromGame(store, raw, String(body.character), Number(body.index), demo), notes: '' }) };
    case 'game-equip': case 'game-save': {
      const index = Number(body.index), character = String(body.character);
      if (!raw.characters?.data?.[character] || !(index >= 0 && index < 10)) throw Object.assign(new Error('Slot non valido'), { status: 400 });
      if (!session) {
        // Profilo di prova: "salva" copia davvero quello che si ha addosso nello slot, così la pagina mostra il risultato.
        if (body.action === 'game-save') {
          const slots = demoLoadouts(store, raw, character), eq = raw.characterEquipment?.data?.[character]?.items || [];
          slots[index] = { nameHash: Number(body.nameHash) || slots[index].nameHash || constants(store).loadoutNameHashes[0], colorHash: Number(body.colorHash) || slots[index].colorHash || constants(store).loadoutColorHashes[0],
            iconHash: Number(body.iconHash) || slots[index].iconHash || constants(store).loadoutIconHashes[0],
            items: eq.filter(it => SLOTS.includes(SLOT_OF[it.bucketHash]) && it.itemInstanceId).map(it => ({ itemInstanceId: it.itemInstanceId, plugItemHashes: [] })) };
        }
        return { ok: true, demo: true };
      }
      const base = { loadoutIndex: index, characterId: character, membershipType: session.membership.membershipType };
      if (body.action === 'game-equip') await bungie(session, '/Platform/Destiny2/Actions/Loadouts/EquipLoadout/', base);
      else {
        const now = raw.characterLoadouts?.data?.[character]?.loadouts?.[index] || {};
        await bungie(session, '/Platform/Destiny2/Actions/Loadouts/SnapshotLoadout/', { ...base,
          nameHash: Number(body.nameHash) || now.nameHash || constants(store).loadoutNameHashes[0],
          colorHash: Number(body.colorHash) || now.colorHash || constants(store).loadoutColorHashes[0],
          iconHash: Number(body.iconHash) || now.iconHash || constants(store).loadoutIconHashes[0] });
      }
      session.cache = null;
      return { ok: true };
    }
    default: throw Object.assign(new Error('Azione sconosciuta'), { status: 400 });
  }
}

// Per il builder: la richiesta di equipaggiamento di una dotazione salvata.
export const equipRequest = (l, character) => ({ character, items: (l.items || []).map(i => i.id), subclass: l.subclass, armorMods: l.armorMods || {}, mods: l.mods || [], tuning: {} });
