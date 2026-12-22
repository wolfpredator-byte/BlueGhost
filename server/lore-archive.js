// L'Archivio: every piece of lore in the game, not just the books, with the release it came with.
// Books come from the lore tree; the rest is the lore printed on weapons, armor, ships, Ghosts...
// Items show their season as a watermark on the icon. Book chapters have none, so a chapter is dated by
// where its text sits among the lore texts, next to item lore of known seasons (lore is added in release order).
import { chaptersOf } from './lore.js';
import { MARKS, ART } from './cosmetics.js';

const ITEM = 'DestinyInventoryItemDefinition', LORE = 'DestinyLoreDefinition';
const LORE_ROOT = 1993337477;

// Expansion of each season, for the release labels.
const ERA = [[1, 'Destiny 2'], [2, 'La maledizione di Osiride'], [3, 'La Mente Bellica'], [4, 'I Rinnegati'], [8, 'Ombre dal Profondo'],
  [12, 'Oltre la Luce'], [16, 'La Regina dei Sussurri'], [20, "L'Eclissi"], [24, 'La Forma Ultima'], [27, 'Il Limite del Destino']];
const eraOf = (n) => ERA.filter(([from]) => n >= from).at(-1)?.[1] || 'Destiny 2';

// What a piece of item lore is filed under.
export const KINDS = [
  { id: 'libri', name: 'Libri' }, { id: 'armi', name: 'Armi' }, { id: 'armature', name: 'Armature' },
  { id: 'navi', name: 'Navi e veicoli' }, { id: 'spettri', name: 'Spettri' }, { id: 'sottoclassi', name: 'Sottoclassi' },
  { id: 'manufatti', name: 'Manufatti' }, { id: 'altro', name: 'Altro' },
];
const kindOf = (r) => r.item_type === 3 ? 'armi' : r.item_type === 2 ? 'armature'
  : /^(Nave|Veicolo)$/.test(r.type_name) ? 'navi' : /Spettro/.test(r.type_name) ? 'spettri'
  : /^Sottoclasse/.test(r.type_name) ? 'sottoclassi' : /Manufatto/.test(r.type_name) ? 'manufatti'
  : [0, 1, 2].includes(r.class_type) ? 'armature' : 'altro';
const words = (t) => (t.match(/\S+/g) || []).length;

export function loreArchive(store) {
  if (store._loreArchive) return store._loreArchive;
  const seasons = new Map(), byNumber = new Map();
  for (const r of store.world.prepare('SELECT json FROM "DestinySeasonDefinition"').all()) {
    const s = JSON.parse(r.json);
    if (!(s.seasonNumber > 0)) continue;
    const rel = { n: s.seasonNumber, name: s.displayProperties?.name || (s.seasonNumber === 1 ? 'La Guerra Rossa' : `Stagione ${s.seasonNumber}`),
      era: eraOf(s.seasonNumber), start: s.startDate?.slice(0, 10) || null, icon: s.displayProperties?.icon || null, art: ART[s.seasonNumber] ? `/img/destiny_content/pgcr/${ART[s.seasonNumber]}.jpg` : null };
    seasons.set(String(s.hash), rel); byNumber.set(rel.n, rel);
  }
  if (byNumber.get(1)) byNumber.get(1).name = 'La Guerra Rossa';

  // Lore printed on items: one entry per lore text, from the best-known item carrying it.
  const ti = store.idxByTbl, ki = store.idxByKey;
  const rows = store.cat.prepare(`SELECT r.dst AS lore, c.id, c.name, c.icon, c.type_name, c.item_type, c.tier_type, c.class_type, c.redacted, c.rank
    FROM refs r JOIN catalog c ON c.tbl = ? AND c.id = r.src_id WHERE r.src_tbl = ? AND r.key = ? ORDER BY c.redacted, c.rank DESC`).all(ITEM, ti[ITEM], ki.loreHash);
  // Many exotics carry lore with their own hash (Gjallarhorn → lore 1363886209); the reference index
  // leaves out an item pointing at its own hash, so those are found by matching the ids.
  const self = store.cat.prepare(`SELECT c.id AS lore, c.id, c.name, c.icon, c.type_name, c.item_type, c.tier_type, c.class_type, c.redacted, c.rank
    FROM catalog c JOIN catalog l ON l.tbl = ? AND l.id = c.id WHERE c.tbl = ? ORDER BY c.redacted, c.rank DESC`).all(LORE, ITEM).map(r => ({ ...r, self: true }));
  const loreIdx = (h) => store.getDef(LORE, h)?.index ?? null;
  const items = new Map(), points = [];
  for (const r of [...rows, ...self]) {
    const key = String(r.lore);
    if (items.has(key) || !r.name) continue;
    const def = store.getDef(ITEM, r.id);
    if (r.self && String(def?.loreHash) !== key) continue;
    const lore = store.getDef(LORE, key), text = lore?.displayProperties?.description || '';
    if (!text) continue;
    const mark = MARKS[(def?.iconWatermark || def?.iconWatermarkShelved || '').slice(-20, -12)];
    const season = typeof mark === 'number' ? mark : seasons.get(String(def?.seasonHash))?.n || null;
    items.set(key, { lore: key, id: String(r.id), name: lore.displayProperties.name || r.name, item: r.name, icon: r.icon, type: r.type_name,
      kind: kindOf(r), tier: r.tier_type, cls: r.class_type, words: words(text), season, idx: lore.index });
    if (season) points.push([lore.index, season]);
  }
  points.sort((a, b) => a[0] - b[0]);
  // A lore text's season from its neighbours among the dated ones: their median. Where reissues pile up
  // (the median lands on the newest season), the low end is the better guess, as a reissue only dates later.
  const newest = Math.max(...byNumber.keys());
  const dateByIndex = (idx) => {
    if (idx == null || !points.length) return null;
    let lo = 0, hi = points.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (points[m][0] < idx) lo = m + 1; else hi = m; }
    const near = points.slice(Math.max(0, lo - 10), lo + 10).map(p => p[1]).sort((a, b) => a - b);
    const mid = near[near.length >> 1];
    return mid === newest ? near[Math.floor(near.length * .2)] : mid;
  };
  // Items keep their own watermark; the few without one are dated like the books. The newest release
  // reissued a lot of old gear with its own watermark: there, the age of the lore text wins.
  for (const it of items.values()) if (!it.season || it.season === newest) it.season = Math.min(it.season || newest, dateByIndex(it.idx) || newest);

  // Books, with their real cover and the release of their first chapters.
  const books = [], inBooks = new Set(), nodes = [];
  const walk = (hash, shelf, depth) => {
    const n = store.node(hash);
    if (!n || depth > 4) return;
    if (!n.records.length) nodes.push({ hash: String(n.hash), name: n.name });
    if (n.records.length) {
      const def = store.getDef('DestinyPresentationNodeDefinition', n.hash);
      const ch = chaptersOf(store, n);
      const dates = n.records.slice(0, 3).map(r => { const rec = store.getDef('DestinyRecordDefinition', r.hash); if (rec?.loreHash) inBooks.add(String(rec.loreHash)); return dateByIndex(loreIdx(rec?.loreHash)); }).filter(Boolean).sort((a, b) => a - b);
      n.records.slice(3).forEach(r => { const h = store.getDef('DestinyRecordDefinition', r.hash)?.loreHash; if (h) inBooks.add(String(h)); });
      books.push({ hash: String(n.hash), name: n.name.replace(/\s+/g, ' ').trim(), icon: n.icon, cover: def?.displayProperties?.iconSequences?.[1]?.frames?.[0] || null,
        shelf: shelf?.name || '', shelfHash: shelf?.hash || null, count: ch.length, words: ch.reduce((a, c) => a + words(c.text), 0), season: dates[dates.length >> 1] || null,
        chapters: ch.map(c => ({ lore: c.lore, record: String(c.hash), name: c.name, words: words(c.text) })) });
    }
    for (const c of n.nodes) walk(c.hash, { hash: String(n.hash), name: n.name }, depth + 1);
  };
  walk(LORE_ROOT, null, 0);

  const entries = [...items.values()].filter(it => !inBooks.has(it.lore)).map(({ idx, ...it }) => it);
  const counts = Object.fromEntries(KINDS.map(k => [k.id, k.id === 'libri' ? books.length : entries.filter(e => e.kind === k.id).length]));
  store._loreArchive = {
    kinds: KINDS.filter(k => counts[k.id]).map(k => ({ ...k, count: counts[k.id] })),
    releases: [...byNumber.values()].sort((a, b) => b.n - a.n),
    books, entries, nodes,
  };
  return store._loreArchive;
}

// One entry, from a book chapter or an item, with what it belongs to and its neighbours.
export function loreEntry(store, loreHash) {
  const A = loreArchive(store), key = String(loreHash);
  if (!store._loreWhere) {
    const m = new Map();
    for (const b of A.books) b.chapters.forEach((c, i) => c.lore && m.set(c.lore, { book: b, i }));
    for (const e of A.entries) m.set(e.lore, { item: e });
    store._loreWhere = m;
  }
  const at = store._loreWhere.get(key), lore = store.getDef(LORE, key);
  if (!at || !lore) return null;
  const rel = (n) => A.releases.find(r => r.n === n) || null;
  const base = { lore: key, name: (lore.displayProperties?.name || '').replace(/\s+/g, ' ').trim(), subtitle: lore.subtitle || '', text: lore.displayProperties?.description || '' };
  if (at.book) {
    const { book: b, i } = at, { chapters, ...book } = b;
    const nb = (c, n) => c && { lore: c.lore, name: c.name, n };
    return { ...base, kind: 'capitolo', n: i + 1, total: chapters.length, book, release: rel(b.season),
      prev: nb(chapters[i - 1], i), next: nb(chapters[i + 1], i + 2) };
  }
  const e = at.item, same = A.entries.filter(x => x.kind === e.kind).sort((a, b) => (a.season || 0) - (b.season || 0) || a.name.localeCompare(b.name, 'it'));
  const j = same.findIndex(x => x.lore === key), def = store.getDef(ITEM, e.id);
  const nb = (x) => x && { lore: x.lore, name: x.name };
  return { ...base, kind: e.kind, kindName: KINDS.find(k => k.id === e.kind)?.name, item: { ...e, flavor: def?.flavorText || '', screenshot: def?.screenshot || null },
    release: rel(e.season), prev: nb(same[j - 1]), next: nb(same[j + 1]) };
}
