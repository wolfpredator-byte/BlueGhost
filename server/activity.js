// One activity, ready for its page: art, type, place, fireteam, each difficulty with its light level,
// modifiers and rewards, the weekly challenges, the loot that drops there (from each collectible's
// source text, e.g. 'Fonte: incursione "Volta di Vetro".') and the triumph category of the same name.
const ACT = 'DestinyActivityDefinition', ITEM = 'DestinyInventoryItemDefinition', NODE = 'DestinyPresentationNodeDefinition', REC = 'DestinyRecordDefinition';
const MISSING = /missing_icon|placeholder/;
const ok = (p) => (p && !MISSING.test(p) ? p : null);

// Activity name without its difficulty: "Volta di Vetro: Maestro" → "Volta di Vetro".
const baseName = (n) => (n || '').split(':')[0].trim();

// Collectibles by the activity named in their source text, built once.
function lootIndex(store) {
  if (store._lootIndex) return store._lootIndex;
  const m = new Map();
  for (const r of store.world.prepare('SELECT json FROM "DestinyCollectibleDefinition"').all()) {
    const d = JSON.parse(r.json), src = d.sourceString || '';
    if (/everversum/i.test(src)) continue;
    for (const q of src.matchAll(/"([^"]+)"/g)) {
      const k = q[1].trim().toLowerCase();
      if (!m.has(k)) m.set(k, []);
      m.get(k).push(d.itemHash >>> 0);
    }
  }
  return (store._lootIndex = m);
}

// Triumph categories by name (inside the Trionfi tree only), built once.
function triumphCats(store) {
  if (store._triumphCats) return store._triumphCats;
  const m = new Map();
  for (const r of store.world.prepare(`SELECT json FROM "${NODE}"`).all()) {
    const d = JSON.parse(r.json), n = d.displayProperties?.name?.trim();
    if (!n || !d.children?.records?.length) continue;
    const top = store.crumbs(d)[0]?.name;
    if (top !== 'Trionfi' && top !== 'Trionfi storici') continue;
    if (!m.has(n.toLowerCase())) m.set(n.toLowerCase(), String(d.hash >>> 0));
  }
  return (store._triumphCats = m);
}

const itemOut = (store, h) => {
  const it = store.getDef(ITEM, h);
  if (!it?.displayProperties?.name || it.redacted) return null;
  return { id: String(h >>> 0), name: it.displayProperties.name, icon: ok(it.displayProperties.icon), type: it.itemTypeDisplayName || '',
    itemType: it.itemType || 0, tier: it.inventory?.tierType || 0, screenshot: it.screenshot || null, flavor: it.flavorText || '',
    watermark: it.iconWatermark || null, sunset: /perdut[oa] nel tempo/i.test(it.displayProperties.name) };
};

// What drops in an activity, by its name without the difficulty.
export function activityLoot(store, base) {
  // Loot: one entry per name, the current version over the sunset one; exotics first, then weapons, armour, the rest.
  const byName = new Map();
  const idx = lootIndex(store), low = base.toLowerCase(); // il manifest scrive anche "Trono Infranto" senza articolo
  for (const h of idx.get(low) || idx.get(low.replace(/^(il|lo|la|i|gli|le) |^l['’]/, '')) || []) {
    const it = itemOut(store, h);
    if (!it) continue;
    const key = it.name.replace(/\s*\(perdut[oa] nel tempo\)/i, '').toLowerCase();
    const had = byName.get(key);
    if (!had || (had.sunset && !it.sunset)) byName.set(key, it);
  }
  const loot = [...byName.values()];
  const rank = (i) => (i.tier === 6 ? 0 : i.itemType === 3 ? 1 : i.itemType === 2 ? 2 : 3);
  loot.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, 'it'));
  return loot;
}

export function activityPage(store, hash) {
  const def = store.getDef(ACT, hash);
  if (!def?.displayProperties?.name) return null;
  const id = String(def.hash >>> 0), name = def.displayProperties.name, base = baseName(name);
  const dp = (tbl, h) => (h ? store.getDef(tbl, h)?.displayProperties : null) || null;
  const type = dp('DestinyActivityTypeDefinition', def.activityTypeHash);
  const dest = dp('DestinyDestinationDefinition', def.destinationHash);
  const place = dp('DestinyPlaceDefinition', def.placeHash);

  // Every difficulty of this activity (this one included), easiest first.
  const sibs = [id, ...store.variants(ACT, id).map(v => String(v.id))];
  const seen = new Set();
  let variants = sibs.map(h => {
    const d = store.getDef(ACT, h);
    if (!d) return null;
    const mods = [];
    for (const m of d.modifiers || []) {
      const md = dp('DestinyActivityModifierDefinition', m.activityModifierHash);
      if (!md?.name || mods.some(x => x.name === md.name)) continue;
      // Some descriptions carry game placeholders ("{var:3027371367}") that only the game can fill in.
      const description = (md.description || '').replace(/\s*[({]var:\d+[)}]/g, '').replace(/\s*:\s*$/, '.').trim();
      mods.push({ name: md.name, description, icon: ok(md.icon) });
    }
    const rewards = [];
    for (const r of d.rewards || []) for (const ri of r.rewardItems || []) { const it = itemOut(store, ri.itemHash); if (it && !rewards.some(x => x.id === it.id)) rewards.push(it); }
    const label = d.displayProperties?.name?.includes(':') ? d.displayProperties.name.split(':').slice(1).join(':').trim() : 'Normale';
    return { hash: h, name: d.displayProperties?.name || name, label, light: d.activityLightLevel || 0, modifiers: mods, rewards, current: h === id };
  }).filter(v => v && !(seen.has(v.label + v.light) || !seen.add(v.label + v.light)))
    .sort((a, b) => a.light - b.light || a.modifiers.length - b.modifiers.length);
  // Drop legacy copies with no light level, and the unlabelled base when named difficulties exist.
  if (variants.some(v => v.light)) variants = variants.filter(v => v.light);
  if (variants.some(v => v.label !== 'Normale')) variants = variants.filter(v => v.label !== 'Normale');
  // Same name twice (a legacy copy): keep this page's own, else the one with the most modifiers.
  const best = new Map();
  for (const v of variants) {
    const had = best.get(v.label);
    if (!had || (!had.current && (v.current || v.modifiers.length > had.modifiers.length))) best.set(v.label, v);
  }
  variants = variants.filter(v => best.get(v.label) === v);

  const challenges = (def.challenges || []).map(c => {
    const o = store.getDef('DestinyObjectiveDefinition', c.objectiveHash);
    if (!o?.displayProperties?.name) return null;
    return { name: o.displayProperties.name, description: o.displayProperties.description || o.progressDescription || '',
      rewards: (c.dummyRewards || []).map(r => itemOut(store, r.itemHash)).filter(Boolean) };
  }).filter(Boolean);

  const loot = activityLoot(store, base);

  const catHash = triumphCats(store).get(base.toLowerCase());
  const cat = catHash ? store.node(catHash) : null;
  const triumphs = cat ? { hash: cat.hash, name: cat.name, records: cat.records.filter(r => !r.lore).map(r => {
    const d = store.getDef(REC, r.hash);
    return { hash: r.hash, name: r.name, icon: r.icon, description: r.description, score: r.score, objectives: (d?.objectiveHashes || []).length };
  }) } : null;

  const m = def.matchmaking || {};
  return {
    hash: id, name, base, description: def.displayProperties.description || '', art: ok(def.pgcrImage),
    icon: ok(def.displayProperties.icon) || ok(type?.icon), type: type ? { name: type.name, icon: ok(type.icon) } : null,
    destination: dest ? { hash: String(def.destinationHash >>> 0), name: dest.name, description: dest.description || '' } : null,
    place: place?.name || null, light: def.activityLightLevel || 0,
    party: { min: m.minParty || 1, max: m.maxParty || m.maxPlayers || 1 }, matchmade: !!m.isMatchmade, oath: !!m.requiresGuardianOath,
    guided: !!def.guidedGame, pvp: !!def.isPvP,
    variants, challenges, loot, triumphs,
  };
}
