// Dati per il builder: mod da combattimento per ogni pezzo di armatura, con il costo in energia, e colonne di perk di un'arma.
import { SLOT_OF, tuningMods } from './player.js';

const ITEM = 'DestinyInventoryItemDefinition';
const WEAPON_PERKS = 4241085061; // categoria di socket "Caratteristiche arma"
export const MOD_CATEGORY = { helmet: 'enhancements.v2_head', arms: 'enhancements.v2_arms', chest: 'enhancements.v2_chest', legs: 'enhancements.v2_legs', classItem: 'enhancements.v2_class_item' };

export const tuning = (store) => tuningMods(store);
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

// Il manufatto della stagione: gradi, scelte che servono per aprirli e caratteristiche. Il gioco non permette di attivarle da fuori.
export function artifact(store) {
  if (store._artifact !== undefined) return store._artifact;
  const all = store.hasTable('DestinyArtifactDefinition') ? store.world.prepare('SELECT json FROM DestinyArtifactDefinition').all().map(r => JSON.parse(r.json)) : [];
  const a = all.filter(x => !x.redacted && x.tiers?.length).sort((x, y) => y.index - x.index)[0];
  return (store._artifact = a ? {
    name: a.displayProperties.name, icon: a.displayProperties.icon,
    tiers: a.tiers.map(t => ({ name: t.displayTitle, min: t.minimumUnlockPointsUsedRequirement || 0, perks: t.items.map(i => {
      const e = store.entry(ITEM, i.itemHash >>> 0);
      const texts = (store.getDef(ITEM, i.itemHash)?.perks || []).map(p => store.getDef('DestinySandboxPerkDefinition', p.perkHash)?.displayProperties?.description?.trim()).filter(Boolean);
      return e?.name ? { hash: e.id, name: e.name, icon: e.icon, description: [...new Set(texts)].join('\n') || e.description } : null;
    }).filter(Boolean) })),
  } : null);
}

// Bonus dei set di armature: { hash: { name, perks: [{ n, name, description }] } }.
export function armorSets(store) {
  return (store._armorSets ??= Object.fromEntries(store.world.prepare('SELECT json FROM DestinyEquipableItemSetDefinition').all().map(r => JSON.parse(r.json))
    .filter(s => s.setPerks?.length && s.displayProperties?.name).map(s => [String(s.hash >>> 0), { name: s.displayProperties.name, perks: s.setPerks.map(p => {
      const d = store.getDef('DestinySandboxPerkDefinition', p.sandboxPerkHash)?.displayProperties;
      return { n: p.requiredSetCount, name: d?.name || '', description: d?.description || '' };
    }) }])));
}

// Gli "Spiriti" degli oggetti di classe esotici: ogni copia ne ha due. Il manifest non li elenca, ma hanno tutti la stessa prima parola.
export function spirits(store, exoticArmor) {
  const item = exoticArmor.find(e => slotOf(store, e.id) === 'classItem'), entries = store.getDef(ITEM, item?.id)?.sockets?.socketEntries || [];
  const word = entries.map(e => store.entry(ITEM, e.singleInitialItemHash >>> 0)).find(e => e?.plug_cat === 'intrinsics')?.name.split(' ')[0];
  if (!word) return [];
  return store.cat.prepare("SELECT id AS hash, name, icon FROM catalog WHERE tbl = ? AND plug_cat = 'intrinsics' AND name LIKE ? ORDER BY name").all(ITEM, `${word} %`);
}

// Un'arma per il builder: slot e colonne di perk (canna, caricatore, peculiarità…), senza mod e cosmetici.
export function builderWeapon(store, id) {
  const e = store.entry(ITEM, Number(id) >>> 0);
  if (e?.item_type !== 3) return null;
  const columns = (store.item(id)?.sockets || []).filter(c => Number(c.categoryHash) === WEAPON_PERKS).flatMap(c => c.sockets)
    .map(s => ({ i: s.index, plugs: s.plugs.map(({ hash, name, icon, description, type, canRoll, enhanced }) => ({ hash, name, icon, description, type, canRoll, enhanced: enhanced?.hash })) }));
  return { id: e.id, name: e.name, icon: e.icon, type_name: e.type_name, tier_type: e.tier_type, slot: slotOf(store, e.id), columns };
}
