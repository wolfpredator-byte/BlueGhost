// Dati per il builder: mod da combattimento per ogni pezzo di armatura, con il costo in energia, e colonne di perk di un'arma.
import { SLOT_OF } from './player.js';

const ITEM = 'DestinyInventoryItemDefinition';
const WEAPON_PERKS = 4241085061; // categoria di socket "Caratteristiche arma"
export const MOD_CATEGORY = { helmet: 'enhancements.v2_head', arms: 'enhancements.v2_arms', chest: 'enhancements.v2_chest', legs: 'enhancements.v2_legs', classItem: 'enhancements.v2_class_item' };

export const slotOf = (store, hash) => SLOT_OF[store.getDef(ITEM, hash >>> 0)?.inventory?.bucketTypeHash] || null;

/**
 * Le mod di ogni pezzo: { helmet: [{ hash, name, icon, description, cost, cheap, hashes }], … }.
 * L'elenco è quello dell'armatura leggendaria più recente. Molte mod esistono anche in una versione scontata, che il gioco
 * dà solo con il manufatto stagionale: qui è una voce sola, con il costo normale e quello scontato (cheap).
 */
export function armorMods(store) {
  if (store._armorMods) return store._armorMods;
  const newest = {};
  for (const r of store.search({ sec: 'armature', tier: 5, cls: 1, limit: 500, sort: 'index', offset: 0 }).rows) consider(r.id);
  function consider(id) {
    const d = store.getDef(ITEM, id), slot = SLOT_OF[d?.inventory?.bucketTypeHash];
    if (!MOD_CATEGORY[slot] || d.index < (newest[slot]?.index ?? -1)) return;
    const set = (d.sockets?.socketEntries || []).find(e => e.reusablePlugSetHash
      && store.getDef(ITEM, e.singleInitialItemHash)?.plug?.plugCategoryIdentifier === MOD_CATEGORY[slot])?.reusablePlugSetHash;
    if (set) newest[slot] = { index: d.index, set };
  }
  const out = {};
  for (const slot of Object.keys(MOD_CATEGORY)) {
    const by = new Map();
    for (const { plugItemHash: h } of store.getDef('DestinyPlugSetDefinition', newest[slot]?.set)?.reusablePlugItems || []) {
      const d = store.getDef(ITEM, h), e = store.entry(ITEM, h >>> 0), cost = d?.plug?.energyCost?.energyCost;
      if (!e?.name || cost == null) continue; // alloggiamenti vuoti o bloccati
      if (!by.has(e.name)) by.set(e.name, []);
      by.get(e.name).push({ e, d, cost });
    }
    out[slot] = [...by.values()].map(list => {
      list.sort((a, b) => b.cost - a.cost);
      const { e, d, cost } = list[0];
      // Alcune mod hanno più effetti, ognuno nel suo perk: la descrizione dell'oggetto ne riporta uno solo.
      const texts = (d.perks || []).map(p => store.getDef('DestinySandboxPerkDefinition', p.perkHash)?.displayProperties?.description?.trim()).filter(Boolean);
      const cheap = list.at(-1).cost;
      return { hash: e.id, name: e.name, icon: e.icon, description: [...new Set(texts)].join('\n') || e.description, cost,
        ...(cheap < cost ? { cheap } : {}), hashes: list.map(x => x.e.id) };
    }).sort((a, b) => a.name.localeCompare(b.name, 'it'));
  }
  return (store._armorMods = out);
}

// Un'arma per il builder: slot e colonne di perk (canna, caricatore, peculiarità…), senza mod e cosmetici.
export function builderWeapon(store, id) {
  const e = store.entry(ITEM, Number(id) >>> 0);
  if (e?.item_type !== 3) return null;
  const columns = (store.item(id)?.sockets || []).filter(c => Number(c.categoryHash) === WEAPON_PERKS).flatMap(c => c.sockets)
    .map(s => ({ i: s.index, plugs: s.plugs.map(({ hash, name, icon, description, type, canRoll, enhanced }) => ({ hash, name, icon, description, type, canRoll, enhanced: enhanced?.hash })) }));
  return { id: e.id, name: e.name, icon: e.icon, type_name: e.type_name, tier_type: e.tier_type, slot: slotOf(store, e.id), columns };
}
