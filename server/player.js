// Profilo del giocatore: legge GetProfile da Bungie e lo traduce con il manifest in una forma pronta per la pagina.
import fs from 'node:fs';
import { config } from './config.js';
import { bungie } from './auth.js';
import { gradeOf } from './rolls.js';

const ITEM = 'DestinyInventoryItemDefinition';
// 100 profilo, 102 deposito, 103 valute, 200 personaggi, 201 inventari, 205 equipaggiamento,
// 300 istanze, 301 obiettivi, 304 statistiche, 305 socket, 310 plug inseribili pezzo per pezzo (per la calibrazione), 900 trionfi.
// 202 avanzamento settimanale, 204 attività disponibili (per "Cosa faccio oggi"), 206 dotazioni del gioco.
const COMPONENTS = '100,102,103,104,200,201,202,204,205,206,300,301,304,305,310,900';
const CACHE_MS = 30e3;

export const BUCKETS = {
  subclass: 3284755031,
  kinetic: 1498876634, energy: 2465295065, power: 953998645,
  helmet: 3448274439, arms: 3551918588, chest: 14239492, legs: 20886954, classItem: 1585787867,
  ghost: 4023194814, vehicle: 2025709351, ship: 284967655, emblem: 4274335291,
  pursuits: 1345459588, consumables: 1469714392, mods: 3313201758, vault: 138197802,
};
const WEAPON_SLOTS = ['kinetic', 'energy', 'power'];
const ARMOR_SLOTS = ['helmet', 'arms', 'chest', 'legs', 'classItem'];
export const SLOT_OF = Object.fromEntries(Object.entries(BUCKETS).map(([k, v]) => [v, k]));
// Le sei statistiche delle armature (Armor 3.0), nell'ordine del gioco.
export const ARMOR_STATS = [2996146975, 392767087, 1943323491, 1735777505, 144602215, 4244567218];

// Plug da mostrare come perk (voce del catalogo): niente mod, cosmetici e alloggiamenti vuoti.
export const PERK_CAT = /^(frames|intrinsics|barrels|magazines|scopes|stocks|grips|guards|blades|arrows|bowstrings|tubes|batteries|origins|v400\.weapon\.mod_|(?:\w+\.)+(?:supers|aspects|fragments|grenades|prism_grenade|melee|class_abilities|movement|totems|trinkets|transcendence)$)/;
export const isPerkPlug = (e) => !!e?.name && PERK_CAT.test(e.plug_cat || '') && !/vuot|empty/i.test(e.name);

// Profilo grezzo: da Bungie (con la sessione) o, in sviluppo, dal file di prova DEMO_PROFILE.
export async function rawProfile(session, refresh = false) {
  if (!session) return JSON.parse(fs.readFileSync(config.demoProfile, 'utf8'));
  if (!refresh && session.cache && Date.now() - session.cache.at < CACHE_MS) return session.cache.data;
  const m = session.membership;
  const data = await bungie(session, `/Platform/Destiny2/${m.membershipType}/Profile/${m.membershipId}/?components=${COMPONENTS}`);
  session.cache = { at: Date.now(), data };
  return data;
}

// Collezione: 800 dice quali oggetti sono sbloccati, 305 porta anche gli insiemi di plug (shader, decori, emote).
// Si chiede a parte perché pesa, e serve solo alle mappe di Estetica.
export async function rawCollection(session) {
  if (!session) return rawProfile(null);
  if (session.collection && Date.now() - session.collection.at < 300e3) return session.collection.data;
  const m = session.membership;
  const data = await bungie(session, `/Platform/Destiny2/${m.membershipType}/Profile/${m.membershipId}/?components=305,800`);
  session.collection = { at: Date.now(), data };
  return data;
}

// Cosa è sbloccato in una sezione. Le versioni con lo stesso nome contano come una voce sola, come negli elenchi.
// "unknown" sono le voci che Bungie non segna nella collezione: non si può dire che manchino.
export const OWNABLE = ['armi', 'armature', 'estetica', 'sottoclassi'];
const ownedCache = new WeakMap(); // profilo grezzo -> sezione -> risultato: cambiando filtro non si rifà il conto
export function buildOwned(store, raw, secId) {
  const kept = ownedCache.get(raw) || ownedCache.set(raw, new Map()).get(raw);
  if (kept.get(secId)?.store !== store) kept.set(secId, { store, data: computeOwned(store, raw, secId) });
  return kept.get(secId).data;
}
// Gli stessi dati per filtrare gli elenchi (store.section).
export function ownedFilter(store, raw, secId) {
  const o = buildOwned(store, raw, secId), have = new Set(o.owned), dark = new Set(o.unknown);
  const no = store.collectionIndex(secId).flatMap(g => g.map(i => i.id)).filter(id => !have.has(id) && !dark.has(id));
  return { ok: JSON.stringify(o.owned), no: JSON.stringify(no) };
}

function computeOwned(store, raw, secId) {
  const seen = new Map(); // hash del collezionabile -> sbloccato da almeno un personaggio
  for (const part of [raw.profileCollectibles?.data, ...Object.values(raw.characterCollectibles?.data || {})]) {
    for (const [h, c] of Object.entries(part?.collectibles || {})) seen.set(h, seen.get(h) || !(c.state & 1));
  }
  const plugs = new Map();
  for (const part of [raw.profilePlugSets?.data, ...Object.values(raw.characterPlugSets?.data || {})]) {
    for (const list of Object.values(part?.plugs || {})) for (const p of list) {
      const old = plugs.get(String(p.plugItemHash >>> 0)) || {};
      plugs.set(String(p.plugItemHash >>> 0), { enabled: old.enabled || !!p.enabled, insert: old.insert || !!p.canInsert });
    }
  }
  const owned = [], unknown = [];
  const by = { tab: {}, type: {}, dmg: {}, cls: {} }; // [sbloccati, totale] per scheda, tipo, elemento e classe
  // Dove si ottiene ciò che manca: i testi una volta sola, poi per ogni hash il numero del suo.
  const sources = [], from = {}, index = new Map();
  let groups = 0, got = 0; // per le collezioni: quanti oggetti (varianti contate una volta) e quanti sbloccati
  for (const group of store.collectionIndex(secId)) {
    const marks = group.flatMap(i => {
      const p = plugs.get(i.id);
      // I decori universali e i frammenti risultano sempre attivi, anche da sbloccare: per loro conta se si possono inserire.
      return [i.collectible && seen.get(i.collectible), p && (i.universal ? p.insert : p.enabled)].filter(v => typeof v === 'boolean');
    });
    if (marks.length) {
      groups++; if (marks.includes(true)) got++;
      // Un'arma e il suo schema stanno nello stesso gruppo, ma solo l'arma ha l'elemento: si guardano tutte le voci.
      for (const k in by) for (const v of new Set(group.map(i => i[k]).filter(x => x != null && x !== ''))) { const n = by[k][v] ??= [0, 0]; n[1]++; if (marks.includes(true)) n[0]++; }
    }
    if (marks.includes(true)) owned.push(...group.map(i => i.id));
    else if (!marks.length) unknown.push(...group.map(i => i.id));
    else {
      const spare = group.find(i => i.from)?.from; // una versione senza fonte prende quella delle altre
      for (const i of group) {
        const text = i.from || spare;
        if (!text) continue;
        if (!index.has(text)) index.set(text, sources.push(text) - 1);
        from[i.id] = index.get(text);
      }
    }
  }
  return { owned, unknown, total: groups, got, by, sources, from };
}

// Mod di calibrazione delle armature di livello 5: { hash: { name, d: [sei statistiche] } }. Una statistica sale di 5 e un'altra
// scende di 5; quella bilanciata (low) dà +1 alle tre statistiche più basse del pezzo. "empty" è l'alloggiamento vuoto.
export const TUNING = 'core.gear_systems.armor_tiering.plugs.tuning.mods';
export function tuningMods(store) {
  if (store._tuning) return store._tuning;
  const out = {};
  for (const { id } of store.cat.prepare('SELECT id FROM catalog WHERE tbl = ? AND plug_cat = ?').all(ITEM, TUNING)) {
    const d = store.getDef(ITEM, id), d6 = ARMOR_STATS.map(() => 0);
    const stats = d.investmentStats || [];
    for (const s of stats) { const i = ARMOR_STATS.indexOf(s.statTypeHash >>> 0); if (i >= 0 && !s.isConditionallyActive) d6[i] += s.value; }
    out[id] = { name: d.displayProperties.name, d: d6, ...(stats.length && stats.every(s => s.isConditionallyActive) ? { low: true } : {}), ...(stats.length ? {} : { empty: true }) };
  }
  return (store._tuning = out);
}
// +n alle tre statistiche più basse: così funzionano la calibrazione bilanciata e il capolavoro delle armature nuove.
const onLowest = (plain, n) => {
  const lowest = new Set(plain.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, 3).map(x => x[1]));
  return plain.map((_, i) => lowest.has(i) ? n : 0);
};
export const tuningDelta = (mod, plain) => mod?.low ? onLowest(plain, 1) : mod?.d || ARMOR_STATS.map(() => 0);
const MASTERWORK = 'v460.plugs.armor.masterworks', MASTERWORK_MAX = 5;
// Bungie elenca i plug inseribili di tutti gli oggetti: si tengono solo quelli di calibrazione e i perk delle armi con più
// di una scelta ({ id: { socket: [hash] } }), il resto pesa e non serve.
function trimPlugs(store, raw) {
  const part = raw.itemComponents?.reusablePlugs;
  if (part && !part.trimmed) {
    const mods = tuningMods(store), data = {}, perks = {}, kinds = new Map();
    const isPerk = (h) => {
      if (!kinds.has(h)) kinds.set(h, isPerkPlug(store.entry(ITEM, h)));
      return kinds.get(h);
    };
    const weapons = new Set([...itemsById(raw)].filter(([, it]) => store.getDef(ITEM, it.itemHash >>> 0)?.itemType === 3).map(([id]) => id));
    for (const id of weapons) for (const [i, list] of Object.entries(part.data?.[id]?.plugs || {})) {
      const ok = list.filter(p => p.canInsert && p.enabled && isPerk(p.plugItemHash >>> 0)).map(p => String(p.plugItemHash >>> 0));
      if (ok.length > 1) (perks[id] ??= {})[i] = ok;
    }
    for (const [id, { plugs }] of Object.entries(part.data || {})) for (const list of Object.values(plugs || {})) {
      if (list.some(p => mods[p.plugItemHash >>> 0])) data[id] = list.filter(p => p.canInsert && p.enabled).map(p => String(p.plugItemHash >>> 0)).filter(h => mods[h]);
    }
    raw.itemComponents.reusablePlugs = { trimmed: true, data, perks };
  }
  return raw.itemComponents?.reusablePlugs || {};
}
export const tuningPlugs = (store, raw) => trimPlugs(store, raw).data || {};
export const perkPlugs = (store, raw) => trimPlugs(store, raw).perks || {};

export const POSTMASTER = 215593132;
// Gli oggetti a pila (materiali) non hanno un'istanza: si riconoscono dal tipo.
export const lostKey = (it) => it.itemInstanceId && String(it.itemInstanceId) !== '0' ? String(it.itemInstanceId) : `h${it.itemHash >>> 0}`;
export function itemsById(raw) {
  const lists = [raw.profileInventory?.data?.items, ...[raw.characterInventories, raw.characterEquipment].flatMap(p => Object.values(p?.data || {}).map(c => c.items))];
  return new Map(lists.flatMap(l => l || []).filter(i => i.itemInstanceId).map(i => [String(i.itemInstanceId), i]));
}

// Dotazioni salvate nel gioco. Ogni oggetto porta i plug che avrebbe (sockets) e quelli diversi da adesso (diff).
// plugItemHashes segue gli indici dei socket; UNSET vuol dire "non cambiare".
const UNSET = 2166136261;
export function gameLoadouts(store, raw, charId) {
  const nameOf = (h) => store.getDef(ITEM, h >>> 0)?.displayProperties?.name || '';
  return (raw.characterLoadouts?.data?.[charId]?.loadouts || []).map((l, index) => {
    const items = (l.items || []).filter(i => i.itemInstanceId && String(i.itemInstanceId) !== '0').map(i => {
      const now = raw.itemComponents?.sockets?.data?.[i.itemInstanceId]?.sockets || [], diff = [];
      const sockets = now.map((s, n) => {
        const h = (i.plugItemHashes?.[n] ?? UNSET) >>> 0;
        if (!h || h === UNSET || h === (s.plugHash || 0) >>> 0) return s;
        const name = nameOf(h);
        if (name) diff.push({ i: n, hash: h, name, now: s.plugHash ? nameOf(s.plugHash) : '' });
        return { ...s, plugHash: h };
      });
      return { id: String(i.itemInstanceId), sockets, diff };
    });
    const look = (tbl, h) => store.getDef(tbl, h >>> 0);
    return { index, items, name: items.length ? look('DestinyLoadoutNameDefinition', l.nameHash)?.name || `Dotazione ${index + 1}` : '',
      icon: look('DestinyLoadoutIconDefinition', l.iconHash)?.iconImagePath || '', color: look('DestinyLoadoutColorDefinition', l.colorHash)?.colorImagePath || '',
      hashes: [l.nameHash, l.iconHash, l.colorHash].map(h => String((h || 0) >>> 0)) };
  });
}
// Nomi, icone e colori tra cui scegliere, nell'ordine del gioco.
export function loadoutLooks(store) {
  const list = (tbl, key) => store.world.prepare(`SELECT json FROM ${tbl}`).all().map(r => JSON.parse(r.json)).filter(d => d[key] && !d.redacted)
    .sort((a, b) => a.index - b.index).map(d => ({ hash: String(d.hash >>> 0), v: d[key] }));
  return { names: list('DestinyLoadoutNameDefinition', 'name'), icons: list('DestinyLoadoutIconDefinition', 'iconImagePath'), colors: list('DestinyLoadoutColorDefinition', 'colorImagePath') };
}

// Il manufatto addosso è un oggetto con le caratteristiche nei primi sette alloggiamenti.
export const ARTIFACT_BUCKET = 1506418338;
function artifactOf(equipped) {
  const a = equipped.find(e => e.bucket === ARTIFACT_BUCKET && e.plugs?.length);
  return { artifactId: a?.hash || null, artifact: (a?.plugs || []).filter(p => p.i < 7).map(p => p.hash) };
}

export function buildPlayer(store, raw) {
  const tunable = tuningPlugs(store, raw), choices = perkPlugs(store, raw);
  const entry = (h) => store.entry(ITEM, h >>> 0);
  const def = (tbl, h) => store.getDef(tbl, h >>> 0);
  const nameOf = (tbl, h) => def(tbl, h)?.displayProperties?.name || '';
  const ic = raw.itemComponents || {};
  const instances = ic.instances?.data || {}, sockets = ic.sockets?.data || {}, stats = ic.stats?.data || {}, objectives = ic.objectives?.data || {};
  const statName = new Map();
  const statLabel = (h) => {
    if (!statName.has(h)) statName.set(h, store.entry('DestinyStatDefinition', h >>> 0)?.name || '');
    return statName.get(h);
  };

  const objectiveList = (list) => (list || []).map(o => {
    const d = def('DestinyObjectiveDefinition', o.objectiveHash);
    return {
      label: d?.progressDescription || '', progress: o.progress ?? 0, total: o.completionValue ?? d?.completionValue ?? 1,
      complete: !!o.complete, percent: d?.valueStyle === 6 || d?.inProgressValueStyle === 6,
    };
  }).filter(o => o.label || o.total > 1);

  // "as": gli stessi socket ma con altri plug (per le dotazioni del gioco).
  // Un oggetto posseduto: definizione + istanza (potere, elemento, perk scelti, statistiche).
  const item = (it, charObjectives, as) => {
    const e = entry(it.itemHash);
    if (!e?.name) return null;
    const d = def(ITEM, it.itemHash);
    const inst = it.itemInstanceId ? instances[it.itemInstanceId] : null;
    const out = {
      hash: e.id, instanceId: it.itemInstanceId || null, name: e.name, icon: e.icon, type: e.type_name, tier: e.tier_name,
      tierType: e.tier_type, itemType: e.item_type, quantity: it.quantity > 1 ? it.quantity : undefined,
      slot: SLOT_OF[d?.inventory?.bucketTypeHash] || null,
      classType: d?.classType ?? 3,
      // Art for the vault: the screenshot and the season watermark that goes over the icon.
      ...(d?.screenshot && { screenshot: d.screenshot }),
      ...((d?.iconWatermark || d?.quality?.displayVersionWatermarkIcons?.[0]) && { watermark: d.iconWatermark || d.quality.displayVersionWatermarkIcons[0] }),
    };
    if (inst) {
      if (inst.primaryStat?.value) out.power = inst.primaryStat.value;
      if (inst.damageTypeHash) { out.element = nameOf('DestinyDamageTypeDefinition', inst.damageTypeHash); out.elementHash = String(inst.damageTypeHash >>> 0); out.elementIcon = def('DestinyDamageTypeDefinition', inst.damageTypeHash)?.displayProperties?.icon || null; }
      if (inst.energy) out.energy = { used: inst.energy.energyUsed, capacity: inst.energy.energyCapacity };
      if (inst.gearTier) out.gearTier = inst.gearTier; // livello da 1 a 5; le armi e armature vecchie non ce l'hanno
      if (it.state & 4) out.masterwork = true;
      if (it.state & 8) out.crafted = true;
      if (it.state & 1) out.locked = true;
    }
    const sk = as || (it.itemInstanceId && sockets[it.itemInstanceId]?.sockets);
    if (sk) {
      // Plug scelti, per indice di socket: la pagina dell'oggetto li usa per mostrare il "tuo" roll nel calcolatore.
      out.plugs = sk.map((s, i) => s.plugHash && s.isEnabled !== false ? { i, hash: String(s.plugHash >>> 0) } : null).filter(Boolean);
      out.perks = out.plugs.map(p => {
        const pe = entry(p.hash);
        return isPerkPlug(pe) ? { hash: pe.id, name: pe.name, icon: pe.icon, cat: pe.plug_cat } : null;
      }).filter(Boolean);
    }
    // Voto del roll: per ogni colonna il perk attivo e gli altri che la copia può attivare.
    if (out.itemType === 3 && sk && !as) {
      const cols = sk.map((s, i) => s.plugHash && s.isEnabled !== false && isPerkPlug(entry(s.plugHash))
        ? [s.plugHash >>> 0, ...(choices[it.itemInstanceId]?.[i] || []).filter(h => h !== String(s.plugHash >>> 0))] : null).filter(Boolean);
      const g = gradeOf(store, it.itemHash, cols);
      if (g) out.grade = g;
    }
    // Perk che la copia ha ma non sono quelli attivi.
    if (!as && choices[it.itemInstanceId]) {
      const on = new Set(out.plugs?.map(x => x.hash));
      out.alt = Object.values(choices[it.itemInstanceId]).flat().filter(h => !on.has(h)).map(h => ({ hash: h, name: entry(h).name }));
    }
    // Mod da combattimento montate (il builder le riprende da qui).
    if (out.itemType === 2 && sk) out.mods = sk.filter(s => s.plugHash && /^enhancements\.v2_(?!general)/.test(def(ITEM, s.plugHash)?.plug?.plugCategoryIdentifier || '')
      && def(ITEM, s.plugHash).plug.energyCost).map(s => String(s.plugHash >>> 0));
    // Armature: statistiche di base, cioè senza le mod (che il builder aggiunge da sé). Si sommano i plug dei tiri casuali,
    // dell'archetipo, del capolavoro e della calibrazione; se non ci sono (armature vecchie) si parte dal totale e si tolgono le mod.
    if (out.itemType === 2 && ARMOR_SLOTS.includes(out.slot) && sk) {
      const base = Object.fromEntries(ARMOR_STATS.map(h => [h, 0]));
      const modStats = Object.fromEntries(ARMOR_STATS.map(h => [h, 0]));
      let tuned = null, level = null, oldFull = true; // level: capolavoro delle armature nuove, da 0 a 5
      for (const s of sk) {
        if (!s.plugHash || s.isEnabled === false) continue;
        if (tuningMods(store)[s.plugHash >>> 0]) { tuned = String(s.plugHash >>> 0); continue; } // dopo, sul resto
        const pd = def(ITEM, s.plugHash), cat = pd?.plug?.plugCategoryIdentifier || '';
        if (cat === MASTERWORK) level = Math.max(0, ...(pd.investmentStats || []).filter(x => x.isConditionallyActive).map(x => x.value));
        else if (cat.startsWith(`${MASTERWORK}.`)) oldFull = (pd.investmentStats || []).some(x => ARMOR_STATS.includes(x.statTypeHash >>> 0));
        for (const inv of pd?.investmentStats || []) {
          const h = inv.statTypeHash >>> 0;
          if (!(h in base) || inv.isConditionallyActive) continue;
          if (cat.startsWith('enhancements.')) modStats[h] += inv.value; else base[h] += inv.value;
        }
      }
      const fromTotal = !Object.values(base).some(Boolean);
      if (fromTotal) {
        const total = it.itemInstanceId && stats[it.itemInstanceId]?.stats;
        for (const h of ARMOR_STATS) base[h] = Math.max(0, (total?.[h]?.value || 0) - modStats[h]);
      }
      let plain = ARMOR_STATS.map(h => base[h]);
      // Sulle armature nuove il gioco segna il bonus del capolavoro come "condizionato": vale solo per le statistiche senza tiro.
      if (level && !fromTotal) plain = onLowest(plain, level).map((x, i) => x + plain[i]);
      // Quanto crescerebbe ancora portandola al capolavoro: le vecchie danno +2 a tutte.
      if (level !== null && level < MASTERWORK_MAX) out.grow = onLowest(plain, MASTERWORK_MAX - level);
      else if (level === null && !oldFull) out.grow = plain.map(() => 2);
      const delta = tuningDelta(tuningMods(store)[tuned], plain);
      out.base = plain.map((v, i) => v + delta[i]);
      if (tuned) {
        const options = [...new Set([tuned, ...(tunable[it.itemInstanceId] || [])])];
        if (options.some(h => !tuningMods(store)[h].empty)) out.tuning = { now: tuned, plain, options };
      }
      const model = sk.map(s => s.plugHash && entry(s.plugHash)).find(e => e?.plug_cat === 'armor_archetypes');
      if (model) out.model = model.name; // archetipo: quali statistiche favorisce
      const setHash = d?.equippingBlock?.equipableItemSetHash;
      if (setHash) out.set = { hash: String(setHash >>> 0), name: nameOf('DestinyEquipableItemSetDefinition', setHash) };
    }
    const st = it.itemInstanceId && stats[it.itemInstanceId]?.stats;
    if (st) out.stats = Object.values(st).map(s => ({ name: statLabel(s.statHash), value: s.value })).filter(s => s.name);
    const ob = (it.itemInstanceId && objectives[it.itemInstanceId]?.objectives) || charObjectives?.[it.itemHash]?.objectives;
    if (ob) out.objectives = objectiveList(ob);
    if (d?.inventory?.expirationTooltip && it.expirationDate) out.expires = it.expirationDate;
    return out;
  };

  const byId = itemsById(raw);
  const profile = raw.profile?.data || {};
  const characters = Object.values(raw.characters?.data || {})
    .sort((a, b) => new Date(b.dateLastPlayed) - new Date(a.dateLastPlayed))
    .map(c => {
      const id = c.characterId;
      const uninst = raw.characterUninstancedItemComponents?.[id]?.objectives?.data;
      const equipped = (raw.characterEquipment?.data?.[id]?.items || []).map(it => { const o = item(it, uninst); return o && it.bucketHash === ARTIFACT_BUCKET ? { ...o, bucket: ARTIFACT_BUCKET } : o; }).filter(Boolean);
      const inv = (raw.characterInventories?.data?.[id]?.items || []).map(it => ({ it, bucket: it.bucketHash }));
      const pursuits = inv.filter(x => x.bucket === BUCKETS.pursuits).map(x => item(x.it, uninst)).filter(Boolean);
      const carried = inv.filter(x => x.bucket !== BUCKETS.pursuits && x.bucket !== BUCKETS.consumables && x.bucket !== BUCKETS.mods)
        .map(x => { const o = item(x.it, uninst); return o && x.bucket === POSTMASTER ? { ...o, post: true } : o; }).filter(Boolean);
      const lost = inv.filter(x => x.bucket === POSTMASTER).map(x => {
        const e = entry(x.it.itemHash);
        return e?.name && { key: lostKey(x.it), name: e.name, icon: e.icon, quantity: x.it.quantity, power: instances[x.it.itemInstanceId]?.primaryStat?.value,
          stuck: !!def(ITEM, x.it.itemHash)?.doesPostmasterPullHaveSideEffects };
      }).filter(Boolean);
      const titleDef = c.titleRecordHash ? def('DestinyRecordDefinition', c.titleRecordHash) : null;
      const bySlot = Object.fromEntries(equipped.map(e => [e.slot, e]));
      return {
        id, classType: c.classType,
        className: nameOf('DestinyClassDefinition', c.classHash),
        race: nameOf('DestinyRaceDefinition', c.raceHash),
        light: c.light, lastPlayed: c.dateLastPlayed, minutesPlayed: Number(c.minutesPlayedTotal) || 0,
        emblem: c.emblemBackgroundPath || '', emblemIcon: c.emblemPath || '',
        title: titleDef?.titleInfo?.titlesByGender?.Male || titleDef?.displayProperties?.name || '',
        stats: Object.entries(c.stats || {}).map(([h, v]) => ({ hash: h, name: statLabel(Number(h)), value: v }))
          .filter(s => s.name && !/potere|power|luce/i.test(s.name)),
        subclass: bySlot.subclass || null,
        ...artifactOf(equipped),
        weapons: WEAPON_SLOTS.map(s => bySlot[s]).filter(Boolean),
        armor: ARMOR_SLOTS.map(s => bySlot[s]).filter(Boolean),
        extras: equipped.filter(e => !['subclass', ...WEAPON_SLOTS, ...ARMOR_SLOTS].includes(e.slot)),
        // Taglie: oggetti con obiettivi da 'Taglia'; il resto delle "Imprese" sono missioni e oggetti delle missioni.
        bounties: pursuits.filter(p => p.itemType === 26),
        quests: pursuits.filter(p => p.itemType !== 26),
        carried,
        lost: { items: lost, size: def('DestinyInventoryBucketDefinition', POSTMASTER)?.itemCount || 21 },
        loadouts: gameLoadouts(store, raw, id).map(l => ({ ...l, items: l.items.map(x => {
          const it = byId.get(x.id);
          if (!it || !x.diff.length) return { id: x.id };
          const o = item(it, null, x.sockets);
          return { id: x.id, diff: x.diff.map(d => ({ name: d.name, now: d.now })), plugs: o?.plugs, perks: o?.perks, mods: o?.mods };
        }) })),
      };
    });

  const vault = (raw.profileInventory?.data?.items || [])
    .filter(it => it.bucketHash === BUCKETS.vault)
    .map(it => item(it)).filter(Boolean);

  const currencies = (raw.profileCurrencies?.data?.items || []).map(it => {
    const e = entry(it.itemHash);
    return e?.name ? { hash: e.id, name: e.name, icon: e.icon, quantity: it.quantity } : null;
  }).filter(Boolean);

  const rec = raw.profileRecords?.data || {};
  const tracked = rec.trackedRecordHash ? (() => {
    const r = def('DestinyRecordDefinition', rec.trackedRecordHash);
    const state = rec.records?.[rec.trackedRecordHash];
    return r ? { hash: String(rec.trackedRecordHash >>> 0), name: r.displayProperties?.name, description: r.displayProperties?.description,
      icon: r.displayProperties?.icon, objectives: objectiveList(state?.objectives || state?.intervalObjectives) } : null;
  })() : null;

  return {
    name: profile.userInfo ? `${profile.userInfo.bungieGlobalDisplayName || profile.userInfo.displayName}${profile.userInfo.bungieGlobalDisplayNameCode ? '#' + String(profile.userInfo.bungieGlobalDisplayNameCode).padStart(4, '0') : ''}` : '',
    lastPlayed: profile.dateLastPlayed,
    characters, vault, currencies,
    triumphs: { active: rec.activeScore ?? null, legacy: rec.legacyScore ?? null, lifetime: rec.lifetimeScore ?? null, tracked },
  };
}
