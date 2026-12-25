// Pulizia del deposito: per ogni account, quali oggetti sono "da scartare" (junk) e quali "da tenere sempre" (keep), cifrati in junk.enc.
// Bungie non permette di smontare da fuori. Permette però di mettere e togliere il lucchetto: il sito blocca quello che si tiene e sblocca
// quello che si scarta, poi in gioco si smonta dal deposito tutto ciò che non ha il lucchetto.
import { vault, hasSecret } from './vault.js';
import { SLOT_OF, POSTMASTER, gameLoadouts } from './player.js';
import { listBuilds } from './builds.js';
import { action, reason, STOP } from './equip.js';
import { usedByBuilds } from '../public/cleanup-rules.js';

const ITEM = 'DestinyInventoryItemDefinition';
const box = vault('junk.enc', 'junk-v1', 'Liste "da scartare"', { keep: true });
const MAX = 3000;
let loaded = null, demo = {};
const all = () => loaded ??= new Map(box.read());
const bad = (msg, status = 400) => Object.assign(new Error(msg), { status });

export const marksOf = (session) => session ? all().get(session.membership.membershipId) || {} : demo;

// Armi e armature del profilo, e il motivo per cui alcune non si toccano.
export function gearOf(store, raw, builds) {
  const list = new Map(), safe = {}, chars = Object.values(raw.characters?.data || {}).sort((a, b) => String(b.dateLastPlayed).localeCompare(String(a.dateLastPlayed)));
  const put = (it, char, worn) => {
    const d = it.itemInstanceId && store.getDef(ITEM, it.itemHash >>> 0), slot = SLOT_OF[d?.inventory?.bucketTypeHash];
    if (![2, 3].includes(d?.itemType) || !slot || slot === 'subclass') return;
    const id = String(it.itemInstanceId), exotic = d.inventory.tierType === 6, why = worn ? 'worn' : exotic && d.itemType === 3 ? 'exotic' : exotic && slot === 'classItem' ? 'classItem'
      : it.bucketHash === POSTMASTER ? 'post' : it.state & 8 ? 'crafted' : null;
    // Per gli oggetti nel deposito Bungie vuole comunque un personaggio: va bene uno qualunque.
    list.set(id, { id, name: d.displayProperties?.name || '', locked: !!(it.state & 1), post: it.bucketHash === POSTMASTER, character: char || chars[0]?.characterId });
    if (why) safe[id] = why;
  };
  for (const it of raw.profileInventory?.data?.items || []) put(it);
  for (const [c, x] of Object.entries(raw.characterInventories?.data || {})) for (const it of x.items || []) put(it, c);
  for (const [c, x] of Object.entries(raw.characterEquipment?.data || {})) for (const it of x.items || []) put(it, c, true);
  for (const c of Object.keys(raw.characters?.data || {})) for (const l of gameLoadouts(store, raw, c)) for (const it of l.items) if (list.has(String(it.id))) safe[it.id] ??= 'loadout';
  for (const id of usedByBuilds(builds, [...list.values()], (h) => store.getDef(ITEM, Number(h) >>> 0)?.displayProperties?.name)) safe[id] ??= 'build';
  return { list, safe };
}

export function junkState(store, session, raw) {
  return { marks: marksOf(session), safe: gearOf(store, raw, listBuilds(session)).safe };
}

// body.set: { id: 'junk' | 'keep' | null }. Un oggetto protetto non si può segnare da scartare.
export function changeMarks(store, session, raw, body) {
  if (session && !hasSecret) throw bad('Il sito non può ancora salvare la lista sul tuo account.', 503);
  const { list, safe } = gearOf(store, raw, listBuilds(session));
  let next = { ...marksOf(session) }, skipped = 0;
  const set = Object.entries(body?.set && typeof body.set === 'object' ? body.set : {});
  if (!set.length || set.length > MAX) throw bad('Richiesta non valida');
  for (const [id, m] of set) {
    if (!/^\d{1,20}$/.test(id) || ![null, 'junk', 'keep'].includes(m)) throw bad('Richiesta non valida');
    if (m === null) delete next[id];
    else if (!list.has(id) || (m === 'junk' && safe[id])) skipped++;
    else next[id] = m;
  }
  // Gli oggetti smontati restano in elenco finché c'è posto: il profilo di Bungie a volte arriva incompleto e non si deve perdere la lista.
  if (Object.keys(next).length > MAX) next = Object.fromEntries(Object.entries(next).filter(([id]) => list.has(id)));
  if (Object.keys(next).length > MAX) throw bad(`Si possono segnare al massimo ${MAX} oggetti.`, 409);
  if (!session) demo = next;
  else {
    const id = session.membership.membershipId, before = all().get(id);
    all().set(id, next);
    if (!box.write([...all()])) {
      if (before) all().set(id, before); else all().delete(id);
      throw bad('Non sono riuscito a salvare: riprova tra poco.', 500);
    }
  }
  return { marks: next, safe, skipped };
}

// Lucchetti da cambiare. rest: blocca anche tutto quello che non è da scartare. undo: [{ id, lock }] per tornare a com'era.
export function planLocks(store, session, raw, { rest, undo }) {
  const { list, safe } = gearOf(store, raw, listBuilds(session)), marks = marksOf(session), steps = [];
  const want = undo ? new Map(undo.map(x => [x.id, x.lock])) : null;
  for (const g of list.values()) {
    if (g.post) continue; // tra gli smarriti: prima va ritirato
    const lock = want ? want.get(g.id) : marks[g.id] === 'junk' && !safe[g.id] ? false : rest || marks[g.id] === 'keep' ? true : undefined;
    if (lock !== undefined && lock !== g.locked) steps.push({ id: g.id, lock, character: g.character });
  }
  return steps.sort((a, b) => b.lock - a.lock); // prima si mette al sicuro quello che si tiene
}

// Un lucchetto ogni decimo di secondo, il limite che chiede Bungie. Restituisce il motivo se si è dovuto fermare.
export async function runLocks(session, steps, { stopped, onDone, pause = 110 }) {
  for (const s of steps) {
    if (stopped()) return null;
    const wait = new Promise(r => setTimeout(r, session ? pause : 15));
    try {
      if (session) await action(session, 'SetLockState', { state: s.lock, itemId: s.id, characterId: s.character }, pause);
      onDone(s);
    } catch (e) {
      if (STOP.has(e.code) || e.status === 401) return reason(e.code, e.message);
      onDone(null); // si riprova alla fine
    }
    await wait;
  }
  return null;
}
