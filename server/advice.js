// "Ti conviene" nel companion: cosa vale la pena prendere adesso, rispetto a quello che la persona ha già.
// Dai venditori i perk sono fissi, quindi il voto è preciso; dalle attività arrivano a caso, quindi si dice solo cosa può uscire.
import { rawProfile, buildPlayer, BUCKETS } from './player.js';
import { activitiesOf, vendorSales, resets, costsOf, XUR_ALL } from './today.js';
import { combosFor } from './rolls.js';
import { gearOf, marksOf } from './junk.js';
import { rules } from '../public/cleanup-rules.js';
import { GRADES } from '../public/roll-grade.js';

const ITEM = 'DestinyInventoryItemDefinition';
const rank = (g) => { const i = GRADES.indexOf(g); return i < 0 ? 99 : i; };
const worth = (g) => rank(g) <= rank('A');

// Le offerte dei venditori lette come se fossero oggetti nel deposito: così hanno voto, livello e statistiche come i pezzi veri.
// all: anche quello che questo account non può comprare (per le vetrine pubbliche).
export function offers(store, v, all = false) {
  const items = [], parts = { instances: {}, sockets: {}, stats: {}, reusablePlugs: {} }, info = new Map();
  for (const [h, s] of Object.entries(v.sales?.data || {})) {
    if (!v.items[h]) continue;
    for (const [index, sale] of Object.entries(s.saleItems || {})) {
      const d = store.getDef(ITEM, sale.itemHash);
      // Oltre a "manca lo spazio" (1) e "mancano i materiali" (2), gli altri stati vogliono dire che non si può comprare.
      if (![2, 3].includes(d?.itemType) || (!all && sale.saleStatus & ~3) || !v.items[h].sockets?.data?.[index]) continue;
      const id = `${h}-${index}`;
      items.push({ itemHash: sale.itemHash, itemInstanceId: id, quantity: 1, bucketHash: BUCKETS.vault, state: 0 });
      for (const k of Object.keys(parts)) { const x = v.items[h][k]?.data?.[index]; if (x) parts[k][id] = x; }
      info.set(id, { vendor: h, costs: costsOf(store, sale), short: !!(sale.saleStatus & 2) });
    }
  }
  const raw = { profileInventory: { data: { items } }, itemComponents: Object.fromEntries(Object.entries(parts).map(([k, data]) => [k, { data }])) };
  return { list: buildPlayer(store, raw).vault, info };
}

export async function advice(store, session, character) {
  const raw = await rawProfile(session), p = buildPlayer(store, raw), c = p.characters.find(x => x.id === character) || p.characters[0];
  if (!c) return { items: [], error: null };
  const marks = marksOf(session), { safe } = gearOf(store, raw, []);
  const own = [...p.vault.map(it => ({ ...it, where: 'Deposito' })), ...p.characters.flatMap(x => [...x.weapons, ...x.armor, ...x.carried].map(it => ({ ...it, where: x.className })))]
    .filter(it => it.instanceId && (it.itemType === 3 || (it.itemType === 2 && it.base)));
  const out = [], seen = new Set();
  let error = null;

  // ---------- venditori ----------
  try {
    const v = session ? await vendorSales(store, session, c.id) : raw.demoVendors;
    if (v) {
      const { list, info } = offers(store, v), r = resets();
      const all = list.filter(it => it.itemType === 3 || it.base);
      // 'post': le offerte non contano come pezzi che si hanno già.
      const R = rules([...own, ...all], { ...safe, ...Object.fromEntries(all.map(it => [it.instanceId, 'post'])) }, marks);
      for (const w of all) {
        const d = R.verdict(w), { vendor, costs, short } = info.get(w.instanceId), xur = XUR_ALL.includes(Number(vendor));
        if (d.sound !== 'good' && !(w.tierType === 6 && d.is === 'first')) continue;
        out.push({
          key: `v:${vendor}:${w.name}:${w.grade?.g || (w.stats ? R.total(w) : '')}`, from: 'vendor', name: w.name, hash: w.hash, icon: w.icon, type: w.type, itemType: w.itemType, tierType: w.tierType, gearTier: w.gearTier,
          model: w.model, set: w.set, grade: w.grade, plugs: w.plugs, perks: (w.perks || []).filter(x => x.cat === 'frames').map(x => x.name), ...(w.itemType === 2 && { stat: R.stats(w), total: R.total(w), classType: w.classType }),
          verdict: { ...d, than: d.than && { name: d.than.name, grade: d.than.grade } }, costs, short,
          places: [xur ? 'Xûr' : store.getDef('DestinyVendorDefinition', Number(vendor))?.displayProperties?.name || 'Venditore'], until: xur ? r.xurChange : r.daily,
          score: (w.itemType === 3 ? rank(w.grade?.g) : 5) + (d.is === 'first' ? 0 : .5),
        });
      }
      if (v.missing) error = 'Alcuni venditori non hanno risposto: i loro consigli mancano.';
    }
  } catch (e) { error = e.code === 5 ? 'Le API di Bungie sono in manutenzione.' : `Venditori non disponibili: ${e.message}`; }

  // ---------- attività ----------
  const by = new Map();
  for (const a of activitiesOf(store, raw.characterActivities?.data?.[c.id]?.availableActivities, 200)) for (const r of a.rewards) {
    if (![2, 3].includes(r.itemType) || r.tierType !== 5) continue;
    if (!by.has(r.name)) by.set(r.name, { r, places: new Map() });
    // "Partita veloce" e "Partita veloce: maestro" sono la stessa attività.
    const name = a.name.replace(/:\s*(maestro|gran maestro|leggendario|esperto|normale)$/i, '');
    by.get(r.name).places.set(`${a.type}|${name}`, { name: a.type && !name.startsWith(a.type) ? `${a.type}: ${name}` : name, activity: a.activity });
  }
  for (const [name, { r, places }] of by) {
    const base = { key: `a:${name}`, from: 'activity', name, hash: r.hash, icon: r.icon, type: r.type, itemType: r.itemType, tierType: r.tierType, places: [...places.values()].map(x => x.name), activity: [...places.values()][0].activity };
    if (r.itemType === 3) {
      const combos = combosFor(store, r.hash) || [], top = (m) => combos.find(x => x[m] === 2) || combos.find(x => x[m]);
      const wish = ['pve', 'pvp'].map(m => [m, top(m)?.t]).filter(x => x[1]?.length);
      const mine = own.filter(w => w.name === name && marks[w.instanceId] !== 'junk'), best = mine.map(w => w.grade?.g).filter(Boolean).sort((a, b) => rank(a) - rank(b))[0];
      if (!wish.length || worth(best)) continue;
      out.push({ ...base, wish: Object.fromEntries(wish), have: mine.length ? best || '?' : null, score: 2 + (mine.length ? .5 : 0) + (wish.length > 1 ? 0 : .25) });
    } else {
      // Armature: il pezzo di un set che non si ha ancora al livello 5.
      const d = store.getDef(ITEM, r.hash), set = d?.equippingBlock?.equipableItemSetHash;
      const like = own.filter(w => w.itemType === 2 && w.classType === d?.classType && w.type === r.type && w.set?.hash === String(set >>> 0));
      if (!set || like.some(w => w.gearTier >= 5)) continue;
      out.push({ ...base, set: { name: store.getDef('DestinyEquipableItemSetDefinition', set)?.displayProperties?.name || '' }, have: like.length ? Math.max(...like.map(w => w.gearTier || 0)) : null, classType: d.classType, score: 4 });
    }
  }
  const list = out.sort((a, b) => a.score - b.score || a.name.localeCompare(b.name)).filter(x => !seen.has(x.key) && seen.add(x.key));
  // La pagina ne mostra cinque: in cima tre dai venditori e due dalle attività, così si vedono entrambi.
  const top = [...list.filter(x => x.from === 'vendor').slice(0, 3), ...list.filter(x => x.from === 'activity').slice(0, 2)];
  const items = [...top, ...list.filter(x => !top.includes(x))].slice(0, 40);
  return { items, error, character: c.id, className: c.className };
}
