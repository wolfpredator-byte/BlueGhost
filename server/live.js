// Companion: le ultime armi e armature ottenute, con un verdetto rispetto a quello che la persona ha già.
// Bungie non avvisa quando arriva qualcosa: la pagina richiede ogni pochi secondi un profilo leggero, e quello completo solo se è cambiato un oggetto.
import crypto from 'node:crypto';
import { bungie } from './auth.js';
import { rawProfile, buildPlayer, SLOT_OF, POSTMASTER } from './player.js';
import { action, reason } from './equip.js';
import { gearOf, marksOf, changeMarks } from './junk.js';
import { listBuilds } from './builds.js';
import { rules, SAFE } from '../public/cleanup-rules.js';

const LIGHT = '102,200,201,204,205', LAST = 12;
const bad = (msg, status = 400) => Object.assign(new Error(msg), { status });
const demo = {};

// Gli id degli oggetti crescono nel tempo: quelli più alti sono gli ultimi ottenuti.
const newest = (a, b) => b.instanceId.padStart(20, '0').localeCompare(a.instanceId.padStart(20, '0'));

// Cambia quando un oggetto arriva, sparisce, si sposta o cambia lucchetto.
function signature(session, raw) {
  const h = crypto.createHash('sha1'), rows = [];
  const add = (list, where) => { for (const it of list || []) if (it.itemInstanceId) rows.push(`${it.itemInstanceId}.${it.state}.${where}.${it.bucketHash === POSTMASTER ? 1 : 0}`); };
  add(raw.profileInventory?.data?.items, 'v');
  for (const [c, x] of Object.entries(raw.characterInventories?.data || {})) add(x.items, c);
  for (const [c, x] of Object.entries(raw.characterEquipment?.data || {})) add(x.items, `${c}e`);
  return h.update(rows.sort().join()).update(JSON.stringify(marksOf(session))).digest('base64url').slice(0, 16);
}

// Dove si trova adesso l'ultimo personaggio usato.
function placeOf(store, raw) {
  const c = Object.values(raw.characters?.data || {}).sort((a, b) => String(b.dateLastPlayed).localeCompare(String(a.dateLastPlayed)))[0];
  if (!c) return null;
  const hash = raw.characterActivities?.data?.[c.characterId]?.currentActivityHash, d = hash && store.getDef('DestinyActivityDefinition', hash);
  // Equipaggiare da fuori si può solo fuori dal gioco, in orbita (attività senza nome) o in uno spazio sociale (modalità 40).
  const free = !hash || (!!d && (!d.displayProperties?.name || (d.activityModeTypes || []).includes(40)));
  return { character: c.characterId, className: store.getDef('DestinyClassDefinition', c.classHash)?.displayProperties?.name || '', activity: d?.displayProperties?.name || (hash ? (d ? 'In orbita' : 'In attività') : ''), online: !!hash, free, lastPlayed: c.dateLastPlayed };
}

const brief = (R, w) => w && { id: w.instanceId, hash: w.hash, name: w.name, icon: w.icon, grade: w.grade, gearTier: w.gearTier, where: w.where, ...(w.itemType === 2 && { stats: R.stats(w), total: R.total(w) }) };

// Gli ultimi oggetti ottenuti, dal più recente, ognuno con il verdetto.
export function latest(store, session, raw) {
  const p = buildPlayer(store, raw), marks = marksOf(session), { safe } = gearOf(store, raw, listBuilds(session));
  const items = [
    ...p.vault.map(it => ({ ...it, where: 'Deposito' })),
    ...p.characters.flatMap(c => [...c.weapons, ...c.armor, ...c.carried].map(it => ({ ...it, where: it.post ? 'Oggetti smarriti' : c.className }))),
  ].filter(it => it.instanceId && (it.itemType === 3 || (it.itemType === 2 && it.base)));
  const R = rules(items, safe, marks);
  return items.sort(newest).slice(0, LAST).map(w => {
    const v = R.verdict(w);
    return { ...w, mark: marks[w.instanceId] || null, safe: SAFE[safe[w.instanceId]] || null, ...(w.itemType === 2 && { stat: R.stats(w), total: R.total(w) }), verdict: { ...v, than: brief(R, v.than) } };
  });
}

export async function liveState(store, session, version) {
  const s = session || demo, m = session?.membership;
  const light = session ? await bungie(session, `/Platform/Destiny2/${m.membershipType}/Profile/${m.membershipId}/?components=${LIGHT}`) : await rawProfile(null);
  const now = { place: placeOf(store, light), at: light.responseMintedTimestamp || null };
  if (s.live?.v !== signature(session, light)) {
    // La firma è quella del profilo completo: se Bungie lo dà più vecchio di quello leggero, al giro dopo si riprova.
    const raw = session ? await rawProfile(session, true) : light;
    s.live = { v: signature(session, raw), items: latest(store, session, raw) };
  }
  return version === s.live.v ? { v: version, same: true, ...now } : { v: s.live.v, items: s.live.items, ...now };
}

// what: 'keep' mette il lucchetto in gioco, 'junk' segna l'oggetto da scartare e toglie il lucchetto.
export async function decide(store, session, { id, what }) {
  if (!/^\d{1,20}$/.test(id) || !['keep', 'junk'].includes(what)) throw bad('Richiesta non valida');
  let raw = await rawProfile(session), gear = gearOf(store, raw, listBuilds(session));
  if (!gear.list.has(id)) gear = gearOf(store, raw = await rawProfile(session, true), listBuilds(session));
  const it = gear.list.get(id);
  if (!it) throw bad('Non trovo più questo oggetto tra i tuoi.', 404);
  if (what === 'junk' && gear.safe[id]) throw bad(`Non si può scartare da qui: ${SAFE[gear.safe[id]].toLowerCase()}.`, 409);
  if (what === 'keep' && it.post) throw bad('È tra gli oggetti smarriti: ritiralo in gioco, poi mettici il lucchetto.', 409);
  if (what === 'junk') changeMarks(store, session, raw, { set: { [id]: 'junk' } });
  else if (marksOf(session)[id] === 'junk') changeMarks(store, session, raw, { set: { [id]: null } });
  const lock = what === 'keep';
  if (session && it.locked !== lock) {
    try { await action(session, 'SetLockState', { state: lock, itemId: id, characterId: it.character }, 110); } catch (e) {
      throw bad(`${lock ? 'Lucchetto non messo' : 'Segnata da scartare, ma il lucchetto in gioco è rimasto'}: ${reason(e.code, e.message)}.`, e.status === 401 ? 401 : 502);
    }
    session.cache = null;
  }
  return { ok: true, lock, mark: lock ? null : 'junk', demo: !session };
}
