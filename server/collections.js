// Collections for the Collezioni pages: a presentation node with, for every child, how many collectibles it holds,
// how many the player has unlocked, and a cover (the screenshot of its best item); for every collectible, its art and state.
const RD = 'DestinyRecordDefinition';
const PN = 'DestinyPresentationNodeDefinition', CD = 'DestinyCollectibleDefinition', ITEM = 'DestinyInventoryItemDefinition';

// What only depends on the manifest is kept on the store: collectibles under each node, covers, icons, and the few fields of each item they need.
const kept = (store) => (store._collections ??= { deep: new Map(), cover: new Map(), icons: new Map(), art: new Map() });

// Collectible hashes under each node, deep.
function deep(store, hash) {
  const key = String(hash >>> 0), deepCache = kept(store).deep;
  if (deepCache.has(key)) return deepCache.get(key);
  deepCache.set(key, []); // guards against cycles
  const n = store.getDef(PN, hash >>> 0);
  const ch = n?.children || {};
  const out = [...(ch.collectibles || []).filter(c => {
    const d = store.getDef(CD, c.collectibleHash >>> 0);
    return d && !d.redacted && d.displayProperties?.name;
  }).map(c => String(c.collectibleHash >>> 0)),
  ...(ch.records || []).filter(r => { const d = store.getDef(RD, r.recordHash >>> 0); return d && !d.redacted && d.displayProperties?.name; })
    .map(r => 'r' + (r.recordHash >>> 0)),
  ...(ch.presentationNodes || []).flatMap(c => deep(store, c.presentationNodeHash))];
  deepCache.set(key, out);
  return out;
}

// Art for one collectible: the item's screenshot, icon, watermark and rarity.
function art(store, ch) {
  const d = store.getDef(CD, ch >>> 0);
  const it = d?.itemHash ? store.getDef(ITEM, d.itemHash >>> 0) : null;
  return { d, it, screenshot: it?.screenshot || null, tier: it?.inventory?.tierType || 0,
    watermark: it?.iconWatermark || it?.quality?.displayVersionWatermarkIcons?.[0] || null };
}

// The same, reduced to what covers and icons use: they look at every item many times over.
function slim(store, ch) {
  const { art: seen } = kept(store);
  if (!seen.has(ch)) {
    const a = art(store, ch), icon = a.it?.displayProperties?.icon;
    seen.set(ch, { screenshot: a.screenshot, tier: a.tier, index: a.it?.index || 0, name: a.it?.displayProperties?.name || '', icon, wide: a.it?.secondaryIcon || null });
  }
  return seen.get(ch);
}

// The cover of a node: the screenshot of its best item, exotic first, newest first.
function cover(store, hash) {
  const key = String(hash >>> 0), coverCache = kept(store).cover;
  if (coverCache.has(key)) return coverCache.get(key);
  let best = null;
  for (const ch of deep(store, hash)) {
    if (ch[0] === 'r') continue;
    const a = slim(store, ch);
    if (!a.screenshot) continue;
    if (!best || a.tier > best.tier || (a.tier === best.tier && a.index > best.index)) best = a;
  }
  const out = best ? { screenshot: best.screenshot, name: best.name } : null;
  coverCache.set(key, out);
  return out;
}

// Sections with no screenshots (emblems, shaders, transmats): some of their icons instead, newest first.
// Emblems bring their wide banner, the rest their square icon.
function icons(store, hash) {
  const key = String(hash >>> 0), iconCache = kept(store).icons;
  if (iconCache.has(key)) return iconCache.get(key);
  const out = [];
  for (const ch of deep(store, hash)) {
    if (ch[0] === 'r') continue;
    const a = slim(store, ch);
    if (a.icon) out.push([a.index, a.icon, a.wide]);
  }
  const list = out.sort((a, b) => b[0] - a[0]).slice(0, 36).map(([, icon, wide]) => ({ icon, wide }));
  iconCache.set(key, list);
  return list;
}

// Covers and icons for every node seen so far (server/heavy.js), so no page has to work them out while someone waits.
export function prepareCollections(store) {
  for (const h of [...kept(store).deep.keys()]) if (!cover(store, h)) icons(store, h);
  kept(store).art.clear(); // only needed while computing
}

// Which collectibles the player has unlocked (state bit 1 = not acquired), across profile and characters.
export function unlockedSet(raw) {
  if (!raw) return null;
  const set = new Set();
  for (const part of [raw.profileCollectibles?.data, ...Object.values(raw.characterCollectibles?.data || {})]) {
    for (const [h, c] of Object.entries(part?.collectibles || {})) if (!(c.state & 1)) set.add(String(h));
  }
  // Records (catalysts, medals): complete when the objective-not-completed bit (4) is off.
  for (const part of [raw.profileRecords?.data, ...Object.values(raw.characterRecords?.data || {})]) {
    for (const [h, r] of Object.entries(part?.records || {})) if (!(r.state & 4)) set.add('r' + h);
  }
  return set;
}

export function collectionNode(store, hash, got) {
  const n = store.getDef(PN, hash >>> 0);
  if (!n) return null;
  const dp = (d) => d?.displayProperties || {};
  const progress = (h) => {
    const all = deep(store, h);
    return { total: all.length, got: got ? all.filter(c => got.has(c)).length : null };
  };
  const child = (h, depth) => {
    const d = store.getDef(PN, h >>> 0);
    if (!d || d.redacted || !dp(d).name) return null;
    const kids = d.children?.presentationNodes || [];
    const out = { hash: String(h >>> 0), name: dp(d).name, description: dp(d).description || '', icon: dp(d).icon || null,
      leaf: !kids.length, ...progress(h), cover: cover(store, h) };
    if (!out.cover) out.icons = icons(store, h);
    if (depth > 0 && kids.length) out.children = kids.map(c => child(c.presentationNodeHash, depth - 1)).filter(Boolean);
    return out;
  };
  const items = (n.children?.collectibles || []).map(c => {
    const a = art(store, c.collectibleHash);
    if (!a.d || a.d.redacted || !dp(a.d).name) return null;
    const ch = String(c.collectibleHash >>> 0);
    return { ch, hash: a.it ? String(a.d.itemHash >>> 0) : null, name: dp(a.it).name || dp(a.d).name, icon: dp(a.it).icon || dp(a.d).icon,
      type: a.it?.itemTypeDisplayName || '', tier: a.tier, source: a.d.sourceString || '', screenshot: a.screenshot, watermark: a.watermark,
      owned: got ? got.has(ch) : null };
  }).filter(Boolean);
  const records = (n.children?.records || []).map(r => {
    const d = store.getDef(RD, r.recordHash >>> 0);
    if (!d || d.redacted || !dp(d).name) return null;
    const rh = String(r.recordHash >>> 0);
    return { hash: rh, name: dp(d).name, description: dp(d).description || '', icon: dp(d).icon || null, owned: got ? got.has('r' + rh) : null };
  }).filter(Boolean);
  // Breadcrumbs up to the root of the tree.
  const crumbs = [];
  for (let p = n.parentNodeHashes?.[0]; p; ) {
    const d = store.getDef(PN, p >>> 0);
    if (!d || !dp(d).name) break;
    crumbs.unshift({ hash: String(p >>> 0), name: dp(d).name });
    p = d.parentNodeHashes?.[0];
  }
  return { hash: String(hash >>> 0), name: dp(n).name || '', description: dp(n).description || '', icon: dp(n).icon || null,
    crumbs, ...progress(hash), cover: cover(store, hash), mine: !!got,
    nodes: (n.children?.presentationNodes || []).map(c => child(c.presentationNodeHash, 1)).filter(Boolean), items, records };
}
