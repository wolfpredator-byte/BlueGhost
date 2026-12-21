// Da cosa pescare per le sfide casuali: tipi di arma per slot e attività ancora nel gioco, dai dati del manifest.
import { BUCKETS } from './player.js';

const ACTIVITY = 'DestinyActivityDefinition';
// Il manifest contiene ancora le incursioni ritirate e le playlist: non si possono giocare, quindi non si pescano.
const RETIRED = /^(Leviatano|Sciagura del passato|Corona del tormento)/;
const NOT_ONE = /^(Pantheon|Bis in evidenza|Riproposta in evidenza|Partita veloce|Playlist|Beta|Operazioni dell'Avanguardia|Conquista|Oblazione:)|:\s*Sfida$|\(modalità/i;
let cache = null, cachedFor = null;

export function challengePool(store) {
  if (cache && cachedFor === store) return cache;
  const pool = (type) => {
    const seen = new Map();
    for (const a of store.cat.prepare('SELECT id, base_name n FROM catalog WHERE tbl = ? AND type_name = ? ORDER BY base_name').all(ACTIVITY, type)) {
      if (a.n && !RETIRED.test(a.n) && !NOT_ONE.test(a.n) && !seen.has(a.n)) seen.set(a.n, { id: String(a.id), name: a.n });
    }
    return [...seen.values()];
  };
  // Tipi di arma per slot; quelli con pochissime armi in quello slot sono eccezioni esotiche e si saltano.
  const count = {};
  for (const r of store.world.prepare('SELECT json FROM DestinyInventoryItemDefinition').iterate()) {
    const d = JSON.parse(r.json);
    if (d.itemType !== 3 || d.redacted || !d.equippable || !d.itemTypeDisplayName) continue;
    const c = count[d.inventory?.bucketTypeHash] ??= {};
    c[d.itemTypeDisplayName] = (c[d.itemTypeDisplayName] || 0) + 1;
  }
  const types = (slot) => Object.entries(count[BUCKETS[slot]] || {}).filter(([, n]) => n >= 8).map(([t]) => t).sort();
  cachedFor = store;
  cache = {
    weapons: { kinetic: types('kinetic'), energy: types('energy'), power: types('power') },
    activities: {
      Operazione: pool('Operazione dell\'Avanguardia'), Segreta: pool('Segreta'), Incursione: pool('Incursione'), 'Missione esotica': pool('Missione esotica'),
      PvP: [{ name: 'Tre partite nel Crogiolo' }, { name: 'Due partite di Azzardo' }],
    },
  };
  return cache;
}
