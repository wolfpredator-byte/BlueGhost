// Pulizia del deposito: per ogni account, quali armi sono "da scartare" (junk) e quali "da tenere sempre" (keep), cifrate in junk.enc.
// Bungie non permette di smontare da fuori: il sito segna le armi e le porta sul personaggio.
import { vault, hasSecret } from './vault.js';
import { BUCKETS, POSTMASTER, gameLoadouts } from './player.js';
import { listBuilds } from './builds.js';
import { usedByBuilds } from '../public/cleanup-rules.js';

const ITEM = 'DestinyInventoryItemDefinition';
const box = vault('junk.enc', 'junk-v1', 'Liste "da scartare"', { keep: true });
const MAX = 3000;
let loaded = null, demo = {};
const all = () => loaded ??= new Map(box.read());
const bad = (msg, status = 400) => Object.assign(new Error(msg), { status });
const KINDS = new Set(['kinetic', 'energy', 'power'].map(k => BUCKETS[k]));

export const marksOf = (session) => session ? all().get(session.membership.membershipId) || {} : demo;

// Tutte le armi del profilo e il motivo per cui alcune non si toccano.
export function weaponsOf(store, raw, builds) {
  const list = [], safe = {};
  const put = (it, worn) => {
    const d = it.itemInstanceId && store.getDef(ITEM, it.itemHash >>> 0);
    if (d?.itemType !== 3 || !KINDS.has(d.inventory?.bucketTypeHash)) return;
    const id = String(it.itemInstanceId), why = worn ? 'worn' : d.inventory.tierType === 6 ? 'exotic' : it.bucketHash === POSTMASTER ? 'post'
      : it.state & 1 ? 'locked' : it.state & 8 ? 'crafted' : d.nonTransferrable ? 'fixed' : null;
    list.push({ id, name: d.displayProperties?.name || '' });
    if (why) safe[id] = why;
  };
  for (const it of raw.profileInventory?.data?.items || []) put(it);
  for (const c of Object.values(raw.characterInventories?.data || {})) for (const it of c.items || []) put(it);
  for (const c of Object.values(raw.characterEquipment?.data || {})) for (const it of c.items || []) put(it, true);
  const has = new Set(list.map(w => w.id));
  for (const c of Object.keys(raw.characters?.data || {})) for (const l of gameLoadouts(store, raw, c)) for (const it of l.items) if (has.has(String(it.id))) safe[it.id] ??= 'loadout';
  for (const id of usedByBuilds(builds, list, (h) => store.getDef(ITEM, Number(h) >>> 0)?.displayProperties?.name)) safe[id] ??= 'build';
  return { has, safe };
}

export function junkState(store, session, raw) {
  const { safe } = weaponsOf(store, raw, listBuilds(session));
  return { marks: marksOf(session), safe };
}

// Armi segnate che si possono portare sul personaggio adesso (quelle protette nel frattempo restano dove sono).
export function junkToBring(store, session, raw) {
  const { has, safe } = weaponsOf(store, raw, listBuilds(session));
  return Object.entries(marksOf(session)).filter(([id, m]) => m === 'junk' && has.has(id) && !safe[id]).map(([id]) => id);
}

// body.set: { id: 'junk' | 'keep' | null }. Un'arma protetta non si può segnare.
export function changeMarks(store, session, raw, body) {
  if (session && !hasSecret) throw bad('Il sito non può ancora salvare la lista sul tuo account.', 503);
  const { has, safe } = weaponsOf(store, raw, listBuilds(session));
  let next = { ...marksOf(session) }, skipped = 0;
  const set = Object.entries(body?.set && typeof body.set === 'object' ? body.set : {});
  if (!set.length || set.length > MAX) throw bad('Richiesta non valida');
  for (const [id, m] of set) {
    if (!/^\d{1,20}$/.test(id) || ![null, 'junk', 'keep'].includes(m)) throw bad('Richiesta non valida');
    if (m === null) delete next[id];
    else if (!has.has(id) || (m === 'junk' && safe[id])) skipped++;
    else next[id] = m;
  }
  // Le armi smontate restano in elenco finché c'è posto: il profilo di Bungie a volte arriva incompleto e non si deve perdere la lista.
  if (Object.keys(next).length > MAX) next = Object.fromEntries(Object.entries(next).filter(([id]) => has.has(id)));
  if (Object.keys(next).length > MAX) throw bad(`Si possono segnare al massimo ${MAX} armi.`, 409);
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
