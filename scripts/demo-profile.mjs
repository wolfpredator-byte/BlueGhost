// Crea data/demo_profile.json: un profilo finto nella stessa forma della risposta GetProfile di Bungie,
// con oggetti veri presi dal manifest. Serve a provare la pagina del giocatore senza accesso (DEMO_PROFILE nel .env).
// Uso: node scripts/demo-profile.mjs
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { config } from '../server/config.js';

const pointer = JSON.parse(fs.readFileSync(path.join(config.dataDir, `current_${config.locale}.json`), 'utf8'));
const world = new DatabaseSync(pointer.world, { readOnly: true });
const parse = (r) => JSON.parse(typeof r.json === 'string' ? r.json : Buffer.from(r.json).toString('utf8'));
const items = [];
for (const r of world.prepare('SELECT json FROM DestinyInventoryItemDefinition').iterate()) {
  const d = parse(r);
  if (d.displayProperties?.name && !d.redacted) items.push(d);
}
const plugSets = new Map();
const plugSet = (h) => {
  if (!plugSets.has(h)) {
    const r = world.prepare('SELECT json FROM DestinyPlugSetDefinition WHERE id = ?').get(h | 0);
    plugSets.set(h, r ? parse(r).reusablePlugItems || [] : []);
  }
  return plugSets.get(h);
};

let seed = 7;
const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * n); };
const pick = (list) => list[rnd(list.length)];
let nextId = 6917529000000000000n;
const instances = {}, sockets = {}, stats = {}, objectives = {}, reusable = {};
const TUNING = 'core.gear_systems.armor_tiering.plugs.tuning.mods';

const B = { kinetic: 1498876634, energy: 2465295065, power: 953998645, helmet: 3448274439, arms: 3551918588, chest: 14239492,
  legs: 20886954, classItem: 1585787867, subclass: 3284755031, ghost: 4023194814, pursuits: 1345459588, vault: 138197802 };
const wanted = (d) => d.collectibleHash && d.inventory?.tierType >= 5 && d.sockets && d.inventory.bucketTypeHash;
const ofBucket = (bucket, cls, tier) => items.filter(d => wanted(d) && d.inventory.bucketTypeHash === bucket
  && (cls == null || d.classType === cls) && (tier == null || d.inventory.tierType === tier) && d.inventory.tierType !== 3);

function own(d, bucket, power) {
  const id = String(nextId++);
  instances[id] = { primaryStat: d.itemType === 3 || d.itemType === 2 ? { statHash: 1480404414, value: power } : undefined,
    energy: d.itemType === 2 ? { energyCapacity: 10, energyUsed: 0, energyUnused: 10 } : undefined,
    damageTypeHash: d.defaultDamageTypeHash || undefined, isEquipped: false, canEquip: true };
  // Plug: quello di serie, altrimenti uno a caso tra quelli possibili.
  sockets[id] = { sockets: (d.sockets?.socketEntries || []).map(s => {
    const options = [...(s.reusablePlugItems || []), ...plugSet(s.randomizedPlugSetHash || s.reusablePlugSetHash)];
    // Sottoclasse: al posto degli alloggiamenti vuoti di serie, un aspetto o frammento qualunque.
    const h = (s.randomizedPlugSetHash || (bucket === B.subclass && options.length > 1)) && options.length
      ? pick(bucket === B.subclass ? options.slice(1) : options).plugItemHash : s.singleInitialItemHash || options[0]?.plugItemHash;
    return h ? { plugHash: h >>> 0, isEnabled: true, isVisible: true } : { isEnabled: false, isVisible: false };
  }) };
  stats[id] = { stats: Object.fromEntries(Object.entries(d.stats?.stats || {}).map(([h, s]) => [h, { statHash: Number(h), value: s.value }])) };
  return { itemHash: d.hash >>> 0, itemInstanceId: id, quantity: 1, bucketHash: bucket, state: rnd(3) === 0 ? 5 : 1 };
}

function character(classType, classHash, subclassHash, id) {
  const equipment = [];
  const sub = items.find(d => (d.hash >>> 0) === subclassHash);
  if (sub) equipment.push(own(sub, B.subclass, 0));
  equipment.push(own(pick(ofBucket(B.kinetic, null, 6)), B.kinetic, 2010));
  equipment.push(own(pick(ofBucket(B.energy, null, 5)), B.energy, 2008));
  equipment.push(own(pick(ofBucket(B.power, null, 5)), B.power, 2011));
  for (const [i, slot] of ['helmet', 'arms', 'chest', 'legs', 'classItem'].entries()) {
    equipment.push(own(pick(ofBucket(B[slot], classType, i === 1 ? 6 : 5)), B[slot], 2005 + i));
  }
  const ghost = items.find(d => d.inventory?.bucketTypeHash === B.ghost && d.inventory.tierType === 5 && d.collectibleHash);
  if (ghost) equipment.push(own(ghost, B.ghost, 0));
  // Imprese: alcune taglie e missioni con obiettivi, a metà strada.
  const withObjectives = (type) => items.filter(d => d.itemType === type && d.objectives?.objectiveHashes?.length && d.inventory?.bucketTypeHash === B.pursuits);
  const pursuits = [...Array.from({ length: 4 }, () => pick(withObjectives(26))), ...Array.from({ length: 3 }, () => pick(withObjectives(12)))].map(d => {
    const it = { itemHash: d.hash >>> 0, itemInstanceId: String(nextId++), quantity: 1, bucketHash: B.pursuits, state: 0 };
    objectives[it.itemInstanceId] = { objectives: d.objectives.objectiveHashes.map(h => {
      const o = world.prepare('SELECT json FROM DestinyObjectiveDefinition WHERE id = ?').get(h | 0);
      const total = (o && parse(o).completionValue) || 1;
      const progress = rnd(total + 1);
      return { objectiveHash: h >>> 0, progress, completionValue: total, complete: progress >= total };
    }) };
    return it;
  });
  return {
    character: { characterId: id, classType, classHash, raceHash: pick([898834093, 2803282938, 3887404748]), light: 2012,
      dateLastPlayed: new Date(Date.now() - rnd(5) * 86400e3).toISOString(), minutesPlayedTotal: String(30000 + rnd(90000)),
      emblemBackgroundPath: '/common/destiny2_content/icons/0f5b6a1fbc1c5a8a5f7a4b1e8b6c4a4b.jpg', emblemPath: '',
      stats: { 2996146975: 70, 392767087: 100, 1943323491: 45, 1735777505: 30, 144602215: 60, 4244567218: 85, 1935470627: 2012 } },
    equipment, pursuits,
  };
}

const hunter = character(1, 671679327, 4282591831, '2305843009000000001');
const warlock = character(2, 2271682572, items.find(d => d.itemType === 16 && d.classType === 2)?.hash >>> 0, '2305843009000000002');
const vault = [];
for (let i = 0; i < 200; i++) {
  const slot = pick(['kinetic', 'energy', 'power', 'helmet', 'arms', 'chest', 'legs', 'classItem']);
  const options = ofBucket(B[slot], ['kinetic', 'energy', 'power'].includes(slot) ? null : pick([0, 1, 2]), rnd(5) === 0 ? 6 : 5);
  if (options.length) vault.push(own(pick(options), B.vault, 1950 + rnd(60)));
}
const currencies = [[3159615086, 182340], [2817410917, 1342], [3467984096, 87]].map(([h, q]) => ({ itemHash: h, quantity: q }));
const triumph = items.length && world.prepare('SELECT json FROM DestinyRecordDefinition').all().map(parse).find(r => r.objectiveHashes?.length && r.displayProperties?.name);

const DEMO_RAIDS = [[2136320298, 1441982566, 5, 2], [3181387331, 2122313384, 5, 5], [3022338715, 1044919065, 4, 0]]; // pietra miliare, attività, fasi, fasi fatte
const withChallenges = world.prepare('SELECT json FROM DestinyActivityDefinition').all().map(parse)
  .filter(a => a.displayProperties?.name && !a.redacted && a.challenges?.length && a.pgcrImage);
const demoActivities = () => Array.from({ length: 8 }, (_, i) => { const a = pick(withChallenges); return {
  activityHash: a.hash >>> 0, isVisible: true, isFocusedActivity: i < 3,
  challenges: a.challenges.slice(0, 2).map(c => ({ objective: { objectiveHash: c.objectiveHash, progress: i % 3 === 0 ? 1 : 0, completionValue: 1, complete: i % 3 === 0, visible: true } })),
  visibleRewards: [{ rewardItems: [...(i < 3 ? [forSale.filter(d => d.itemType === 3)[60 + i], forSale.filter(d => d.itemType === 2)[30 + i]].map(d => ({ itemHash: d.hash >>> 0 })) : []), ...(a.rewards || []).flatMap(r => r.rewardItems || [])].map(x => ({ itemQuantity: { itemHash: x.itemHash, quantity: 1 } })) }] }; });
const demoMilestones = () => Object.fromEntries(DEMO_RAIDS.map(([m, a, n, done]) => [m, { milestoneHash: m, activities: [{ activityHash: a,
  challenges: [{ objective: { objectiveHash: 0, complete: done === n } }], phases: Array.from({ length: n }, (_, i) => ({ complete: i < done })) }] }]));
const ids = [hunter, warlock].map(c => c.character.characterId);
// Una taglia che scade oggi e una pronta da riscuotere.
for (const c of [hunter, warlock]) {
  c.pursuits[0].expirationDate = new Date(Date.now() + 5 * 3600e3).toISOString();
  for (const o of objectives[c.pursuits[1].itemInstanceId].objectives) { o.progress = o.completionValue; o.complete = true; }
}
// Un set completo da Cacciatore, per provare i bonus dei set.
const ofSet = (d) => d.equippingBlock?.equipableItemSetHash;
const setHash = ofSet(items.find(d => d.classType === 1 && ofSet(d) && items.filter(o => o.classType === 1 && ofSet(o) === ofSet(d)).length >= 5));
for (const slot of ['helmet', 'arms', 'chest', 'legs', 'classItem']) {
  const d = items.find(o => o.classType === 1 && ofSet(o) === setHash && o.inventory.bucketTypeHash === B[slot]);
  if (d) vault.push(own(d, B.vault, 2000));
}
// Calibrazione: metà delle armature che la prevedono, ognuna con una sola statistica da alzare. Le altre l'hanno bloccata.
for (const [id, { sockets: list }] of Object.entries(sockets)) {
  const defOf = (h) => items.find(d => d.hash >>> 0 === h);
  const i = list.findIndex(s => s.plugHash && defOf(s.plugHash)?.plug?.plugCategoryIdentifier === TUNING);
  if (i < 0) continue;
  if (Number(BigInt(id) % 2n)) { list[i].isEnabled = false; continue; }
  const mods = items.filter(d => d.plug?.plugCategoryIdentifier === TUNING);
  const plus = (d) => d.investmentStats?.find(s => s.value === 5)?.statTypeHash;
  const stat = pick(mods.map(plus).filter(Boolean));
  reusable[id] = { plugs: { [i]: mods.filter(d => !plus(d) || plus(d) === stat).map(d => ({ plugItemHash: d.hash >>> 0, canInsert: true, enabled: true })) } };
}
// Per la pulizia del deposito: dodici doppioni e tre armi su quattro sbloccate.
const guns = vault.map(it => items.find(d => d.hash >>> 0 === it.itemHash)).filter(d => d.itemType === 3 && d.inventory.tierType === 5);
for (const d of guns.slice(0, 12)) vault.push(own(d, B.vault, 1960 + rnd(40)));
vault.filter(it => items.find(d => d.hash >>> 0 === it.itemHash).itemType === 3).forEach((it, i) => { if (i % 4) it.state &= ~1; });
// E anche venti armature doppie, metà sbloccate, con il livello da 1 a 5 su quelle che appartengono a un set.
const plates = vault.map(it => items.find(d => d.hash >>> 0 === it.itemHash)).filter(d => d.itemType === 2);
for (const d of plates.slice(0, 20)) vault.push(own(d, B.vault, 1960 + rnd(40)));
vault.forEach((it, i) => {
  const d = items.find(x => x.hash >>> 0 === it.itemHash);
  if (d.itemType === 2 && i % 2) it.state &= ~1;
  if (d.equippingBlock?.equipableItemSetHash) instances[it.itemInstanceId].gearTier = 1 + i % 5;
});
// Armi con due perk tra cui scegliere in ogni colonna casuale.
for (const it of [...vault, ...hunter.equipment, ...warlock.equipment]) {
  const d = items.find(x => x.hash >>> 0 === it.itemHash);
  if (d.itemType !== 3) continue;
  const plugs = {};
  for (const [i, s] of d.sockets.socketEntries.entries()) {
    const options = s.randomizedPlugSetHash ? plugSet(s.randomizedPlugSetHash) : [], now = sockets[it.itemInstanceId].sockets[i].plugHash;
    if (options.length > 1) plugs[i] = [now, options.find(o => o.plugItemHash >>> 0 !== now).plugItemHash >>> 0].map(h => ({ plugItemHash: h, canInsert: true, enabled: true }));
  }
  reusable[it.itemInstanceId] = { plugs };
}
// Oggetti smarriti del Cacciatore: due pezzi, un materiale e uno che si ritira solo in gioco.
const LOST = 215593132;
for (const slot of ['kinetic', 'helmet']) hunter.pursuits.push({ ...own(ofBucket(B[slot], slot === 'helmet' ? 1 : null, 5)[3], B[slot], 1999), bucketHash: LOST });
hunter.pursuits.push({ itemHash: 3467984096, quantity: 3, bucketHash: LOST, state: 0 });
const stuck = items.find(d => d.doesPostmasterPullHaveSideEffects && d.displayProperties?.name);
if (stuck) hunter.pursuits.push({ itemHash: stuck.hash >>> 0, quantity: 1, bucketHash: LOST, state: 0 });
// Il manufatto addosso, con una caratteristica diversa in ogni alloggiamento.
const EMPTY_ART = 1235188590;
function equipArtifact(c, name) {
  const d = items.find(d => d.inventory?.bucketTypeHash === 1506418338 && d.sockets?.socketEntries?.length > 6 && d.displayProperties.name === name);
  if (!d) return;
  const id = String(6917529300000000000n + BigInt(c.character.classType)), used = new Set([EMPTY_ART]);
  sockets[id] = { sockets: d.sockets.socketEntries.map((e, i) => {
    const hash = i < 7 ? plugSet(e.reusablePlugSetHash).map(p => p.plugItemHash).find(h => !used.has(h)) : EMPTY_ART;
    used.add(hash);
    return { plugHash: hash, isEnabled: true };
  }) };
  c.equipment.push({ itemHash: d.hash >>> 0, itemInstanceId: id, quantity: 1, bucketHash: 1506418338, state: 0 });
}
equipArtifact(hunter, 'Regolatore di Repulsione ANP');
equipArtifact(warlock, 'Diario del Cacciatore');
// Dotazioni del gioco: quella che si ha addosso, una con pezzi del deposito e un perk diverso, una con un pezzo perso, il resto vuoto.
function demoLoadouts(c) {
  const UNSET = 2166136261, looks = ['Name', 'Icon', 'Color'].map(k => world.prepare(`SELECT json FROM DestinyLoadout${k}Definition`).all().map(parse).sort((a, b) => a.index - b.index));
  const plugs = (id) => (sockets[id]?.sockets || []).map(s => s.plugHash || UNSET);
  const kept = c.equipment.filter(i => [B.kinetic, B.energy, B.power, B.helmet, B.arms, B.chest, B.legs, B.classItem, B.subclass].includes(items.find(d => d.hash >>> 0 === i.itemHash >>> 0)?.inventory.bucketTypeHash));
  const now = kept.map(i => ({ itemInstanceId: i.itemInstanceId, plugItemHashes: plugs(i.itemInstanceId) }));
  const swap = now.map(x => ({ ...x }));
  for (const [n, k] of [[0, 'kinetic'], [3, 'helmet'], [4, 'arms']]) {
    const v = vault.find(i => { const d = items.find(d => d.hash >>> 0 === i.itemHash >>> 0); return d.inventory.bucketTypeHash === B[k] && d.inventory.tierType !== 6 && [3, c.character.classType].includes(d.classType); });
    const at = swap.findIndex(x => items.find(d => d.hash >>> 0 === kept.find(i => i.itemInstanceId === x.itemInstanceId)?.itemHash >>> 0)?.inventory.bucketTypeHash === B[k]);
    if (v) swap[at < 0 ? n : at] = { itemInstanceId: v.itemInstanceId, plugItemHashes: plugs(v.itemInstanceId) };
  }
  const mod = items.find(d => d.plug?.plugCategoryIdentifier === 'enhancements.v2_chest' && d.plug.energyCost)?.hash >>> 0;
  const chest = swap.find(x => x.plugItemHashes.length && items.find(d => d.hash >>> 0 === kept.find(i => i.itemInstanceId === x.itemInstanceId)?.itemHash >>> 0)?.inventory.bucketTypeHash === B.chest);
  if (chest) chest.plugItemHashes = chest.plugItemHashes.map((h, i) => i === 1 ? mod : h);
  const lost = now.map((x, i) => i === 1 ? { ...x, itemInstanceId: '6917529999999999999' } : x);
  const one = (n, list) => ({ nameHash: looks[0][n].hash, iconHash: looks[1][n].hash, colorHash: looks[2][n].hash, items: list });
  return { loadouts: [one(0, now), one(4, swap), one(7, lost), ...Array.from({ length: 3 }, () => ({ nameHash: UNSET, iconHash: UNSET, colorHash: UNSET, items: Array.from({ length: 10 }, () => ({ itemInstanceId: '0', plugItemHashes: [] })) }))] };
}
// Offerte dei venditori, solo per il companion in locale: quaranta armi e dieci armature con i loro perk.
const demoVendors = { sales: { data: {} }, items: {}, missing: 0 };
const forSale = items.filter(d => [2, 3].includes(d.itemType) && d.inventory?.tierType === 5 && (d.sockets?.socketEntries || []).some(s => s.randomizedPlugSetHash));
for (const [n, h] of [672118013, 3603221665].entries()) {
  const saleItems = {}, c = { instances: { data: {} }, sockets: { data: {} }, stats: { data: {} } };
  [...forSale.filter(d => d.itemType === 3).slice(n * 20, n * 20 + 20), ...forSale.filter(d => d.itemType === 2).slice(n * 5, n * 5 + 5)].forEach((d, i) => {
    const id = own(d, B.vault, 2000).itemInstanceId;
    saleItems[i] = { vendorItemIndex: i, itemHash: d.hash >>> 0, saleStatus: i % 7 === 6 ? 2 : 0, costs: [{ itemHash: 3159615086, quantity: 2500 }] };
    c.instances.data[i] = { ...instances[id], gearTier: 5 }; c.sockets.data[i] = sockets[id]; c.stats.data[i] = stats[id];
    delete instances[id]; delete sockets[id]; delete stats[id];
  });
  demoVendors.sales.data[h] = { saleItems }; demoVendors.items[h] = c;
}

const profile = {
  demoVendors,
  characterLoadouts: { data: Object.fromEntries([hunter, warlock].map(c => [c.character.characterId, demoLoadouts(c)])) },
  characterActivities: { data: Object.fromEntries(ids.map(id => [id, { availableActivities: demoActivities() }])) },
  characterProgressions: { data: Object.fromEntries(ids.map(id => [id, { milestones: demoMilestones() }])) },
  profile: { data: { userInfo: { displayName: 'Guardiano di prova', bungieGlobalDisplayName: 'Guardiano di prova', bungieGlobalDisplayNameCode: 1234 },
    dateLastPlayed: new Date().toISOString(), characterIds: [hunter.character.characterId, warlock.character.characterId] } },
  characters: { data: { [hunter.character.characterId]: hunter.character, [warlock.character.characterId]: warlock.character } },
  characterEquipment: { data: Object.fromEntries([hunter, warlock].map(c => [c.character.characterId, { items: c.equipment }])) },
  characterInventories: { data: Object.fromEntries([hunter, warlock].map(c => [c.character.characterId, { items: c.pursuits }])) },
  profileInventory: { data: { items: vault } },
  profileCurrencies: { data: { items: currencies } },
  profileRecords: { data: { activeScore: 41230, legacyScore: 98110, lifetimeScore: 139340, trackedRecordHash: triumph?.hash >>> 0,
    records: triumph ? { [triumph.hash >>> 0]: { objectives: triumph.objectiveHashes.map(h => ({ objectiveHash: h, progress: 3, completionValue: 10, complete: false })) } } : {} } },
  itemComponents: { instances: { data: instances }, sockets: { data: sockets }, stats: { data: stats }, objectives: { data: objectives }, reusablePlugs: { data: reusable } },
};
// Collezione: circa quattro oggetti su dieci sbloccati, sempre gli stessi. state 1 = non ancora ottenuto.
const lucky = (h) => Math.imul((h ^ (h >>> 15)) >>> 0, 2654435761) >>> 0 < 0.42 * 2 ** 32;
profile.profileCollectibles = { data: { collectibles: Object.fromEntries(items.filter(d => d.collectibleHash).map(d => [d.collectibleHash >>> 0, { state: lucky(d.collectibleHash) ? 0 : 1 }])) } };
const setPlugs = new Set(world.prepare('SELECT json FROM DestinyPlugSetDefinition').all().flatMap(r => (parse(r).reusablePlugItems || []).map(p => p.plugItemHash >>> 0)));
profile.profilePlugSets = { data: { plugs: { 1: items.filter(d => d.itemType === 19 && !d.collectibleHash && setPlugs.has(d.hash >>> 0))
  .map(d => ({ plugItemHash: d.hash >>> 0, enabled: lucky(d.hash), canInsert: lucky(d.hash) })) } } };
const out = path.join(config.dataDir, 'demo_profile.json');
fs.writeFileSync(out, JSON.stringify(profile));
console.log(`Profilo di prova scritto in ${out}: 2 personaggi, ${vault.length} oggetti nel deposito`);
