// Dati per il builder: mod da combattimento per ogni pezzo di armatura, con il costo in energia, e colonne di perk di un'arma.
import { SLOT_OF, ARTIFACT_BUCKET, tuningMods } from './player.js';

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

// I manufatti tra cui si sceglie: ognuno ha sette alloggiamenti e tre gradi di caratteristiche. Nel manifest sono oggetti con i socket
// (DestinyArtifactDefinition descrive ancora il vecchio manufatto unico). Il grado viene dagli elenchi: quello di un grado contiene anche i precedenti.
export function artifacts(store) {
  if (store._artifacts) return store._artifacts;
  const out = [];
  for (const { id } of store.cat.prepare("SELECT id FROM catalog WHERE tbl = ? AND type_name = 'Manufatto'").all(ITEM)) {
    const d = store.getDef(ITEM, id), entries = d?.sockets?.socketEntries || [];
    if (d?.redacted || d?.inventory?.bucketTypeHash !== ARTIFACT_BUCKET || entries.length < 7) continue;
    const lists = [...new Set(entries.slice(0, 7).map(e => e.reusablePlugSetHash).filter(Boolean))]
      .map(h => (store.getDef('DestinyPlugSetDefinition', h)?.reusablePlugItems || []).map(p => p.plugItemHash)).sort((x, y) => x.length - y.length);
    const seen = new Set(entries.map(e => e.singleInitialItemHash)); // l'alloggiamento vuoto
    out.push({ id: String(id >>> 0), name: d.displayProperties.name, icon: d.displayProperties.icon,
      tiers: lists.map((l, n) => ({ grade: n + 1, perks: l.filter(h => !seen.has(h) && seen.add(h)).map(h => {
        const e = store.entry(ITEM, h >>> 0);
        const texts = (store.getDef(ITEM, h)?.perks || []).map(p => store.getDef('DestinySandboxPerkDefinition', p.perkHash)?.displayProperties?.description?.trim()).filter(Boolean);
        return e?.name ? { hash: e.id, name: e.name, icon: e.icon, description: [...new Set(texts)].join('\n') || e.description } : null;
      }).filter(Boolean) })) });
  }
  return (store._artifacts = out.sort((x, y) => x.name.localeCompare(y.name, 'it')));
}

// Quello che serve per capire il ruolo di un'arma (public/build-rules.js): sottotipo, munizioni, elemento, telaio.
// Il campione che un'arma ferma: 1 barriera, 2 sovraccarichi, 3 inarrestabili. Dall'aggiornamento 9.7.0 lo decide il telaio (tabella di Bungie,
// https://www.bungie.net/7/en/news/article/destiny_update_9_7_0); per le esotiche vale quello che dichiara il manifest. 0: non dichiarato.
// L'ordine conta: i telai particolari prima di quelli generali. Il primo elemento, se c'è, limita la regola a certi tipi di arma.
const GRENADE = 23, HAND = 9, PULSE = 13, SWORD = 18;
const STOPS = [
  [null, /arma termica/i, 2], [null, /arma rovinosa/i, 1], [null, /telaio di supporto/i, 2], [null, /telaio storico ff-55/i, 1], [null, /micro-missile/i, 3],
  [[GRENADE], /controllo area/i, 2], [[GRENADE], /doppio fuoco|ondate/i, 3], [[HAND, PULSE], /raffica pesante/i, 3], [[HAND], /colpo diffuso/i, 2],
  [[SWORD], /modellante/i, 1], [[SWORD], /vorticante/i, 2], [[SWORD], /ondate/i, 3],
  [null, /aggressiv|impatto elevato/i, 3], [null, /adattiv|precisione|slug chirurgico/i, 1], [null, /legger|rapido/i, 2],
];
const TAGS = [[/\[Perforante\]/, 1], [/\[Disturbo\]/, 2], [/\[Stordimento\]/, 3]];
export function championOf(store, d, frame) {
  if (d?.inventory?.tierType !== 6) return STOPS.find(([types, re]) => (!types || types.includes(d?.itemSubType)) && re.test(frame || ''))?.[2] || 0;
  if (d.breakerType) return d.breakerType;
  const text = exoticEffect(store, d.hash).map(e => e.text).join(' ');
  return TAGS.find(([re]) => re.test(text))?.[1] || 0;
}

/** Cosa fanno dei perk (?ids=): { hash: { name, text } }, per mostrarli accanto alla copia che li ha. */
export const perkTexts = (store, ids) => Object.fromEntries(ids.map(id => { const e = store.entry(ITEM, Number(id) >>> 0); return e?.name ? [id, { name: e.name, text: (e.description || '').trim() }] : null; }).filter(Boolean));

const DAMAGE = { 1: 'cinetica', 2: 'arco', 3: 'solare', 4: 'vuoto', 6: 'stasi', 7: 'telascura' };
export function weaponInfo(store, id) {
  const d = store.getDef(ITEM, Number(id) >>> 0);
  const frame = (d?.sockets?.socketEntries || []).map(e => e.singleInitialItemHash && store.entry(ITEM, e.singleInitialItemHash >>> 0)).find(e => e?.plug_cat === 'intrinsics');
  return { sub: d?.itemSubType, ammo: d?.equippingBlock?.ammoType, element: DAMAGE[d?.defaultDamageType] || '', frame: frame?.name || '', exotic: d?.inventory?.tierType === 6, stops: championOf(store, d, frame?.name) };
}

// Cosa fa un'esotica, in parole di Bungie: il perk intrinseco e, per le armi, il tratto esotico. Gli oggetti di classe esotici non
// ne hanno uno fisso (dipende dagli Spiriti), quindi qui restano vuoti.
export function exoticEffect(store, id) {
  const plugs = (store.getDef(ITEM, Number(id) >>> 0)?.sockets?.socketEntries || []).map(e => e.singleInitialItemHash && store.entry(ITEM, e.singleInitialItemHash >>> 0))
    .filter(e => ['intrinsics', 'frames'].includes(e?.plug_cat) && e.description);
  return plugs.map(e => ({ name: e.name, text: e.description.trim() }));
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
  return store.cat.prepare("SELECT id AS hash, name, icon, description FROM catalog WHERE tbl = ? AND plug_cat = 'intrinsics' AND name LIKE ? ORDER BY name").all(ITEM, `${word} %`)
    .filter(s => !/Giochi dei Guardiani/i.test(s.description)); // un vecchio emblema con lo stesso inizio
}

// Un'arma per il builder: slot e colonne di perk (canna, caricatore, peculiarità…), senza mod e cosmetici.
export function builderWeapon(store, id) {
  const e = store.entry(ITEM, Number(id) >>> 0);
  if (e?.item_type !== 3) return null;
  const columns = (store.item(id)?.sockets || []).filter(c => Number(c.categoryHash) === WEAPON_PERKS).flatMap(c => c.sockets)
    .map(s => ({ i: s.index, plugs: s.plugs.map(({ hash, name, icon, description, type, canRoll, enhanced }) => ({ hash, name, icon, description, type, canRoll, enhanced: enhanced?.hash })) }));
  return { id: e.id, name: e.name, icon: e.icon, type_name: e.type_name, tier_type: e.tier_type, slot: slotOf(store, e.id), ...weaponInfo(store, e.id), columns };
}
