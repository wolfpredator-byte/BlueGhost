// One triumph, ready for its page: objectives (with the player's progress when known), rewards,
// score and title, the other triumphs in its category, and a backdrop. Triumphs have no art of their
// own, so the backdrop is the art of the activity the category is named after ("Volta di Vetro" →
// the Volta di Vetro activity art), looked up from the nearest category upwards.
const REC = 'DestinyRecordDefinition', ITEM = 'DestinyInventoryItemDefinition', NODE = 'DestinyPresentationNodeDefinition';
const FALLBACK = '/img/destiny_content/pgcr/social_traveler.jpg';

function activityArt(store) {
  if (store._activityArt) return store._activityArt;
  const m = new Map();
  for (const r of store.world.prepare('SELECT json FROM "DestinyActivityDefinition"').all()) {
    const a = JSON.parse(r.json), n = a.displayProperties?.name?.trim();
    if (n && a.pgcrImage && !/missing|placeholder/.test(a.pgcrImage) && !m.has(n)) m.set(n, { hash: String(a.hash >>> 0), image: a.pgcrImage, name: n });
  }
  return (store._activityArt = m);
}

// Categories named after a place or mode rather than one activity, matched by hand to the art that fits.
const P = (f) => `/img/destiny_content/pgcr/${f}`;
const CURATED = {
  'monumento al trionfo': 'tower.jpg', 'globale': 'social_traveler.jpg', 'i ribelli': 'campaign_renegades.jpg', 'kepler': 'kepler_freeroam.jpg',
  'tronomondo': 'throneworld_freeroam.jpg', 'la luna': 'patrol_moon.jpg', 'città sognante': 'free_roam_dreaming_city.jpg', 'la città sognante': 'free_roam_dreaming_city.jpg',
  'nessus': 'patrol_nessus.jpg', 'zona morta europea': 'patrol_edz.jpg', 'europa': 'solo_europa.jpg', 'leggende': 'raid_kings_fall.jpg',
  'incursioni': 'raid_garden_of_salvation.jpg', 'segrete': 'dungeon_prophecy.jpg', 'assalti': 'vanguard_strike_playlist.jpg', 'missioni esotiche': 'exotic_mission_chrome.jpg',
  'crogiolo': 'crucible_cathedral_of_dusk.jpg', 'competitiva': 'competitive.jpg', 'azzardo': 'gambit_dreamycliffs.jpg', 'stendardo di ferro': 'iron_banner.jpg',
  'impeccabile': 'trials.jpg', 'conquistatore': 'heroic_strike_playlist.jpg', 'pantheon': 'pantheon_golgoroth.jpg', 'pasticceria stellare': 'dawning.jpg',
  '30 anni': '30th-anniversary-dares-of-eternity.jpg', 'la caduta di un re': 'raid_kings_fall.jpg', 'la fine di crota': 'raid_crotas_end.jpg',
  'ultimo desiderio': 'raid_beanstalk.jpg', 'la radice degli incubi': 'raid_root_of_nightmares.jpg', 'promessa del discepolo': 'raid_nemesis.jpg',
  'spettri del profondo': 'dungeon_ghosts_of_the_deep.jpg', "pinnacolo dell'osservatrice": 'dungeon_spire_of_the_watcher.jpg', 'dualità': 'dungeon_duality.jpg',
  'equilibrio': 'dungeon_equilibrium.jpg', 'la forma ultima': 'tfs_m7.jpg', 'la regina dei sussurri': 'throneworld_freeroam.jpg', 'oltre la luce': 'solo_europa.jpg',
  // Past seasons and episodes: art from each one's own seasonal activity.
  'episodio eresia': 's26_exotic.jpg', 'episodio redivivo': 's25_tombs.jpg', 'episodio echi': 'breach_executable.jpg', 'verso la luce': 'onslaught-vostok.jpg',
  'stagione dei desideri': 's23_lair_1.jpg', 'stagione delle arti magiche': 'season_22_imbaru_engine.jpg', 'stagione del profondo': 'season_21_deep_dives.jpg',
  'stagione della resistenza': 'season_20_battleground_exeter.jpg', 'stagione dei serafini': 'season_19_battleground_europa.jpg', 'stagione dei tesori': 'season_18_ketchcrash.jpg',
  'stagione dei tormentati': 'season_17_leviathan.jpg', 'stagione dei rinati': 'battleground_nestegg_s16.jpg', 'stagione dei perduti': 'season_15_astral_alignment.jpg',
  'stagione del tecnosimbionte': 'season_14_override_last_city.jpg', 'stagione degli eletti': 'battleground_undaunted.jpg', 'stagione della caccia': 'season_12_trail_of_the_hunted.jpg',
  'trionfi 2017-2020': 'campaign_homecoming.jpg',
  'lavoro di squadra':'vanguard_strike_playlist.jpg', 'combattimento': 'crucible_cathedral_of_dusk.jpg', 'mondi': 'patrol_edz.jpg', 'esplorazione': 'patrol_nessus.jpg',
};
// The art for a category name: hand-matched, then an activity of that name, then one whose name starts with it.
function artFor(store, name) {
  const key = (name || '').trim().toLowerCase();
  if (!key) return null;
  if (CURATED[key]) return { hash: null, image: P(CURATED[key]), name };
  const arts = activityArt(store);
  if (!store._artLower) store._artLower = new Map([...arts].map(([k, v]) => [k.toLowerCase(), v]));
  const hit = store._artLower.get(key);
  if (hit) return hit;
  if (key.length < 6) return null;
  for (const [k, v] of store._artLower) if (k.startsWith(key + ':') || k.startsWith(key + ' -')) return v;
  return null;
}

// ---------- the triumph section: landing and categories ----------
// Tab roots are looked up from the store, so a manifest that renumbers them still works.
const tabRoots = (store) => {
  const t = Object.fromEntries((store.sections?.()?.trees?.trionfi?.tabs || []).map(x => [x.id, String(x.root)]));
  return { trionfi: t.trionfi || '1866538467', titoli: t.titoli || '616318467', storici: t.storici || '3215903653', titoliStorici: t['titoli-storici'] || '1881970629' };
};

// Done / total over every triumph under a node (signed in only). Memoised per request.
function progressOf(store, raw, hash, memo, depth = 0) {
  if (!raw || depth > 5) return null;
  if (memo.has(hash)) return memo.get(hash);
  const d = store.getDef(NODE, hash);
  const ch = d?.children || {};
  let done = 0, total = 0;
  for (const r of ch.records || []) {
    const rd = store.getDef(REC, r.recordHash);
    if (!rd || rd.redacted || rd.loreHash) continue;
    total++;
    const s = stateOf(raw, String(r.recordHash >>> 0));
    if (s && !(s.state & 4)) done++;
  }
  for (const c of ch.presentationNodes || []) { const p = progressOf(store, raw, String(c.presentationNodeHash >>> 0), memo, depth + 1); if (p) { done += p.done; total += p.total; } }
  const out = { done, total };
  memo.set(hash, out);
  return out;
}

// One category of the triumph section (or a title), with art for it and for each child category,
// and each triumph's objective count and state. Null for nodes outside the section.
export function triumphNode(store, hash, raw, signedIn = false) {
  const R = tabRoots(store), roots = new Set(Object.values(R));
  const n = store.node(hash);
  if (!n) return null;
  const rootHash = roots.has(n.hash) ? n.hash : n.crumbs[0]?.hash;
  if (!roots.has(rootHash)) return null;
  const isTitles = rootHash === R.titoli || rootHash === R.titoliStorici;
  const chain = [...n.crumbs.map(c => c.name), n.name];
  const own = [...chain].reverse().map(x => artFor(store, x)).find(Boolean);
  const art = own?.image || (isTitles ? P('tower.jpg') : FALLBACK);
  const memo = new Map();
  // A seal's title ("Flagello divino") lives on its completion record.
  const titleOf = (h) => { const r = store.getDef(REC, store.getDef(NODE, h)?.completionRecordHash); return r?.titleInfo?.hasTitle ? Object.values(r.titleInfo.titlesByGender || {})[0] : null; };
  const child = (c) => ({ ...c, title: isTitles ? titleOf(c.hash) : undefined, art: artFor(store, c.name)?.image || null, progress: progressOf(store, raw, c.hash, memo),
    children: c.children?.map(g => ({ ...g, art: artFor(store, g.name)?.image || null, progress: progressOf(store, raw, g.hash, memo) })) });
  const records = n.records.filter(r => !r.lore).map(r => {
    const d = store.getDef(REC, r.hash), s = stateOf(raw, r.hash);
    return { ...r, objectives: (d?.objectiveHashes || []).length, done: raw ? !!(s && !(s.state & 4)) : null };
  });
  return {
    ...n, nodes: n.nodes.map(child), records, art, signedIn, section: isTitles ? 'titoli' : 'trionfi', root: rootHash,
    legacy: rootHash === R.storici || rootHash === R.titoliStorici,
    progress: progressOf(store, raw, n.hash, memo),
  };
}

// The section's landing: categories, titles and the legacy lists, each category with its art.
export function triumphHome(store, raw, signedIn = false) {
  const R = tabRoots(store);
  const get = (h) => triumphNode(store, h, raw, signedIn);
  return { trionfi: get(R.trionfi), titoli: get(R.titoli), storici: get(R.storici), titoliStorici: get(R.titoliStorici), signedIn, art: P('tower.jpg') };
}

const stateOf = (raw, hash) => raw?.profileRecords?.data?.records?.[hash] || null;

export function triumphPage(store, hash, raw, signedIn = false) {
  const def = store.getDef(REC, hash);
  if (!def || !def.displayProperties?.name) return null;
  const id = String(def.hash >>> 0);
  const state = stateOf(raw, id);
  const prog = new Map((state?.objectives || state?.intervalObjectives || []).map(o => [String(o.objectiveHash >>> 0), o]));

  const objectives = (def.objectiveHashes || []).map(h => {
    const o = store.getDef('DestinyObjectiveDefinition', h);
    if (!o) return null;
    const p = prog.get(String(h >>> 0));
    return { hash: String(h >>> 0), text: (o.progressDescription || '').trim() || 'Completato', target: o.completionValue || 1,
      progress: p ? p.progress ?? 0 : null, complete: p ? !!p.complete : null, icon: o.displayProperties?.icon || null };
  }).filter(Boolean);

  const rewards = (def.rewardItems || []).map(r => {
    const it = store.getDef(ITEM, r.itemHash);
    if (!it?.displayProperties?.name) return null;
    return { id: String(r.itemHash >>> 0), name: it.displayProperties.name, icon: it.displayProperties.icon, type: it.itemTypeDisplayName || '',
      tier: it.inventory?.tierType || 0, quantity: r.quantity || 1, screenshot: it.screenshot || null, flavor: it.flavorText || '',
      secondary: it.secondaryIcon || null };
  }).filter(Boolean);

  const crumbs = def.parentNodeHashes?.length ? store.crumbs(def) : [];
  const parentHash = def.parentNodeHashes?.[0];
  const parent = parentHash ? store.node(parentHash) : null;
  const siblings = (parent?.records || []).filter(r => !r.lore).map(r => {
    const d = store.getDef(REC, r.hash), s = stateOf(raw, String(r.hash));
    return { hash: String(r.hash), name: r.name, icon: r.icon, description: d?.displayProperties?.description || '', score: d?.completionInfo?.ScoreValue || 0,
      objectives: (d?.objectiveHashes || []).length, done: s ? !(s.state & 4) : null };
  });

  const where = [...crumbs].reverse().map(c => artFor(store, c.name)).find(Boolean) || null;
  const nodeIcon = (h) => store.getDef(NODE, h)?.displayProperties?.icon || null;

  // Record state bits: 1 claimed, 4 objectives not complete.
  const complete = state ? !(state.state & 4) : null;
  return {
    hash: id, name: def.displayProperties.name, description: def.displayProperties.description || '', icon: def.displayProperties.icon || null,
    score: def.completionInfo?.ScoreValue || 0,
    title: def.titleInfo?.hasTitle ? Object.values(def.titleInfo.titlesByGender || {})[0] : null,
    objectives, rewards, complete, signedIn,
    crumbs: crumbs.map(c => ({ ...c, icon: nodeIcon(c.hash) })),
    category: parent ? { hash: String(parent.hash), name: parent.name, icon: parent.icon || nodeIcon(parentHash) } : null,
    siblings,
    art: where?.image || FALLBACK, activity: where,
  };
}
