// Aiuti delle dotazioni condivisi da Companion e builder: da indirizzo del builder a richiesta di equipaggiamento, e i testi di "Torna a com'era".

const SLOTS = [['subclass', 'Sottoclasse'], ['kinetic', 'Cinetica'], ['energy', 'Energia'], ['power', 'Potente'], ['helmet', 'Elmo'], ['arms', 'Braccia'],
  ['chest', 'Torso'], ['legs', 'Gambe'], ['classItem', 'Oggetto di classe']];
export const UNDO = { go: 'Torna a com\'era', busy: 'Sto rimettendo tutto…', done: 'Equipaggiamento di prima rimesso', same: 'Hai già addosso quello che avevi prima.' };

// Build salvata: dal suo indirizzo a pezzi e richiesta per equipaggiarla.
export function fromQuery(b) {
  const q = new URLSearchParams(b.q);
  const parts = (k) => (q.get(k) || '').split(',').filter(Boolean).map(x => x.split(':'));
  const perSlot = (k, sep) => Object.fromEntries(SLOTS.slice(4).map(([s], i) => [s, (q.get(k) || '').split(sep)[i] || '']));
  const plugs = parts('p').map(([i, hs]) => ({ i: Number(i), hashes: (hs || '').split('.').filter(Boolean) }));
  return {
    cls: Number(q.get('c')), sub: q.get('s') || '', plugs, ids: b.items?.length ? b.items : (q.get('a') || '').split('.').filter(Boolean),
    request: {
      mods: (q.get('m') || '').split('.').filter(Boolean).map(Number).filter(n => n >= 0 && n < 6), // x = pezzo senza mod da +10
      armorMods: Object.fromEntries(Object.entries(perSlot('d', '-')).map(([s, v]) => [s, v.split('.').filter(Boolean)])),
      tuning: Object.fromEntries(Object.entries(perSlot('k', '.')).filter(([, v]) => v && v !== '0')),
      guns: parts('g').map(([hash, ps]) => ({ hash, perks: (ps || '').split('.').filter(Boolean) })),
      subclass: q.get('s') ? { hash: q.get('s'), plugs } : null,
    },
  };
}
