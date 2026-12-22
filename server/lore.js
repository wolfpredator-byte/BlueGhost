// La Biblioteca: lore books with their text, and the weapons and armor each chapter names.
// The game doesn't link lore books to items, so the link comes from the text: a chapter that
// names an item ("Asso di Picche") shows it, and the item page shows the chapters that name it.
const ITEM = 'DestinyInventoryItemDefinition';
const LORE_ROOT = 1993337477;
const MAX_PER_CHAPTER = 6;

export function chaptersOf(store, book) {
  return book.records.map(r => {
    const rec = store.getDef('DestinyRecordDefinition', r.hash);
    const lore = rec?.loreHash ? store.getDef('DestinyLoreDefinition', rec.loreHash) : null;
    return { hash: r.hash, lore: rec?.loreHash ? String(rec.loreHash) : null, name: (lore?.displayProperties?.name || r.name || '').replace(/\s+/g, ' ').trim(),
      subtitle: lore?.subtitle || '', text: lore?.displayProperties?.description || '' };
  }).filter(c => c.text);
}

// Every book in the lore tree, with its shelf.
function books(store) {
  const out = [];
  const walk = (hash, parent, depth) => {
    const n = store.node(hash);
    if (!n || depth > 4) return;
    if (n.records.length) out.push({ hash: String(n.hash), name: n.name, icon: n.icon, shelf: parent });
    for (const c of n.nodes) walk(c.hash, { hash: String(n.hash), name: n.name }, depth + 1);
  };
  walk(LORE_ROOT, null, 0);
  return out;
}

// Weapons and armor worth matching by name: exotics, and legendaries with names of two or more words
// (a single common word like "Patto" or "Fine" would match ordinary sentences).
function nameables(store) {
  const rows = store.cat.prepare(`SELECT id, name, icon, type_name, tier_type, item_type, rank, base_key FROM catalog
    WHERE tbl = ? AND item_type IN (2, 3) AND tier_type IN (5, 6) AND redacted = 0 AND name <> '' ORDER BY rank DESC, id`).all(ITEM);
  const byName = new Map();
  for (const r of rows) {
    const name = r.name.trim();
    if (byName.has(name)) continue;
    const words = name.split(/\s+/).length;
    if (r.tier_type === 6 ? name.length < 4 : (words < 2 || name.length < 8)) continue;
    if (!/^\p{Lu}/u.test(name)) continue;
    byName.set(name, { id: String(r.id), name, icon: r.icon, type: r.type_name, tier: r.tier_type });
  }
  return [...byName.values()];
}

const isLetter = (ch) => !!ch && /[\p{L}\p{N}]/u.test(ch);
// Italian weapons go without a definite article ("prese Accompagnatore", "Ultima Parola e Aculeo"),
// while a one-word name used as an ordinary noun usually has one ("la Verità", "il Lamento").
const ARTICLE = /(?:^|[\s"“«(])(?:il|lo|la|i|gli|le|l['’]|(?:de|a|da|ne|su|co)(?:l|llo|lla|i|gli|lle|ll['’]))\s*$/i;
const SENTENCE_START = /(?:^|[.!?:;\n—–-])\s*["“«(]?\s*$/;
const PROPER_BEFORE = /\p{Lu}[\p{L}'’]*\s+(?:(?:di|del|della|dell['’]|degli|dei)\s+)?$/u;
const PROPER_AFTER = /^\s+(?:(?:di|del|della|dell['’]|degli|dei)\s+)?\p{Lu}/u;
function plausible(text, i, name) {
  if (/\s/.test(name)) return true;
  const before = text.slice(Math.max(0, i - 40), i), after = text.slice(i + name.length, i + name.length + 30);
  return !ARTICLE.test(before) && !SENTENCE_START.test(before) && !PROPER_BEFORE.test(before) && !PROPER_AFTER.test(after);
}
function mentions(text, name) {
  let i = text.indexOf(name);
  while (i >= 0) {
    if (!isLetter(text[i - 1]) && !isLetter(text[i + name.length]) && plausible(text, i, name)) return i;
    i = text.indexOf(name, i + 1);
  }
  return -1;
}
const snippetAt = (text, i, len) => {
  const from = Math.max(0, text.lastIndexOf(' ', Math.max(0, i - 90)) + 1), to = Math.min(text.length, i + len + 110);
  return `${from > 0 ? '…' : ''}${text.slice(from, to).replace(/\s+/g, ' ').trim()}${to < text.length ? '…' : ''}`;
};

// Built once per manifest: chapter → items it names, item → chapters that name it.
export function loreIndex(store) {
  if (store._loreIndex) return store._loreIndex;
  const items = nameables(store);
  const byFirst = new Map();
  for (const it of items) { const w = it.name.split(/\s+/)[0]; (byFirst.get(w) || byFirst.set(w, []).get(w)).push(it); }
  const chapterItems = new Map(), itemChapters = new Map();
  for (const b of books(store)) {
    const node = store.node(b.hash);
    chaptersOf(store, node).forEach((c, idx) => {
      const words = new Set(c.text.match(/[\p{L}\p{N}'’-]+/gu) || []);
      const found = [];
      for (const w of words) for (const it of byFirst.get(w) || []) {
        const at = mentions(c.text, it.name);
        if (at < 0) continue;
        found.push({ ...it, at });
        const list = itemChapters.get(it.name) || itemChapters.set(it.name, []).get(it.name);
        list.push({ lore: c.lore, book: b.hash, bookName: b.name, icon: b.icon, shelf: b.shelf?.name || '', n: idx + 1, chapter: c.name, snippet: snippetAt(c.text, at, it.name.length) });
      }
      // Longer names first ("Asso di Picche" before "Asso"), then by where they appear.
      const keep = found.sort((x, y) => y.name.length - x.name.length).filter((x, i, a) => !a.slice(0, i).some(y => y.name.includes(x.name)))
        .sort((x, y) => (y.tier - x.tier) || (x.at - y.at)).slice(0, MAX_PER_CHAPTER).map(({ at, ...it }) => it);
      if (keep.length) chapterItems.set(String(c.hash), keep);
    });
  }
  store._loreIndex = { chapterItems, itemChapters };
  return store._loreIndex;
}

// The chapters naming one item (by its id → name).
export function loreMentions(store, id) {
  const def = store.getDef(ITEM, id);
  const name = def?.displayProperties?.name?.trim();
  if (!name) return [];
  return (loreIndex(store).itemChapters.get(name) || []).slice(0, 12).map(c => ({ ...c, name }));
}
