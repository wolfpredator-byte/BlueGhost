// La storia di Destiny: the world's history as eras and events, told in our own words, each event
// linked to the lore that tells it. The links aren't hand-picked: an event lists the names that mark it
// ("Aurash", "Sathona", "Xi Ro"), and the chapters and item lore whose text names most of them are attached.
import { chaptersOf } from './lore.js';
import { loreArchive } from './lore-archive.js';

export { ERAS } from './lore-story.js';
import { ERAS } from './lore-story.js';

// Every chapter's and every item lore's text, once.
function corpus(store) {
  if (store._loreCorpus) return store._loreCorpus;
  const A = loreArchive(store);
  const chapters = [];
  for (const b of A.books) {
    const node = store.node(b.hash);
    chaptersOf(store, node).forEach((c, i) => chapters.push({ lore: c.lore, book: b.hash, bookName: b.name, cover: b.cover, n: i + 1, chapter: c.name, text: c.text }));
  }
  const items = A.entries.map(e => ({ ...e, text: store.getDef('DestinyLoreDefinition', e.lore)?.displayProperties?.description || '' }));
  return (store._loreCorpus = { chapters, items });
}

// Apostrophes vary (’ and '), so both sides use the straight one.
const flat = (s) => s.replace(/[’‘]/g, "'");
const hits = (raw, rawTerms) => {
  let distinct = 0, total = 0;
  const text = flat(raw), terms = rawTerms.map(flat), lower = text.toLowerCase();
  for (const t of terms) {
    const exact = t !== t.toLowerCase(), hay = exact ? text : lower;
    let n = 0, i = hay.indexOf(t);
    while (i >= 0 && n < 20) { n++; i = hay.indexOf(t, i + t.length); }
    if (n) { distinct++; total += n; }
  }
  return { distinct, total };
};

export function loreTimeline(store) {
  if (store._loreTimeline) return store._loreTimeline;
  const C = corpus(store);
  const best = (list, terms, max, key) => {
    const need = Math.min(2, terms.length);
    const scored = list.map(x => ({ x, ...hits(x.text, terms) })).filter(s => s.distinct >= need)
      .sort((a, b) => b.distinct - a.distinct || b.total - a.total);
    const out = [], seen = new Set();
    for (const s of scored) { const k = key(s.x); if (seen.has(k)) continue; seen.add(k); out.push(s.x); if (out.length === max) break; }
    return out;
  };
  const eras = ERAS.map(era => ({ ...era, events: era.events.map(ev => ({ t: ev.t, d: ev.d,
    chapters: best(C.chapters, ev.terms, 3, c => c.book).map(({ text, ...c }) => c),
    items: best(C.items, ev.terms, 2, i => i.lore).map(i => ({ lore: i.lore, name: i.name, item: i.item, icon: i.icon, type: i.type, tier: i.tier })),
  })) }));
  return (store._loreTimeline = { eras });
}
