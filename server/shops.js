// Negozi e attività in evidenza per tutti, anche per chi non entra. Bungie li dice solo attraverso un personaggio:
// il sito usa un accesso suo, fatto una volta dal proprietario con /auth/negozi.
// È separato dalle sessioni delle persone (sessions.js): sta in un altro file cifrato, con token propri, e uscire dal sito non lo tocca.
// Da qui si legge soltanto, e solo personaggi, attività e vetrine. Verso il pubblico esce quello che si vende, mai dati dell'account.
import { config } from './config.js';
import { vault } from './vault.js';
import { bungie } from './auth.js';
import { activitiesOf, vendorSales, resets, XUR_ALL } from './today.js';
import { offers } from './advice.js';
import { activityWeek } from './activity-hub.js';
import { otherStock } from './vendors.js';
import { GRADES } from '../public/roll-grade.js';
import fs from 'node:fs';

const box = vault('shops.enc', 'shops-v1', 'Negozi');
const KEEP = ['access', 'accessExp', 'refresh', 'refreshExp', 'user', 'membership'];
const AGAIN = 6 * 3600e3, RETRY = 10 * 60e3, SETTLE = 2 * 60e3; // SETTLE: Bungie ci mette un momento a cambiare le vetrine dopo il reset
const VENDOR = 'DestinyVendorDefinition';

let state = null; // { session, snap, lost, error }
const load = () => {
  if (state) return state;
  const [s] = box.read();
  state = { session: null, snap: s?.snap || null, lost: !!s?.lost, error: null };
  if (s?.session) state.session = own(s.session);
  return state;
};
const save = () => box.write([{ session: state.session && Object.fromEntries(KEEP.map(k => [k, state.session[k]])), snap: state.snap, lost: state.lost }]);
// save e drop: auth.js li usa al posto dell'archivio delle sessioni quando rinnova o perde i token.
const own = (s) => {
  const session = { ...Object.fromEntries(KEEP.map(k => [k, s[k]])), save: () => { if (state.session === session) save(); } };
  session.drop = () => { if (state.session === session) { state.session = null; state.lost = true; save(); } };
  return session;
};

// Può collegarlo solo il proprietario: SITE_OWNER è il suo nome Bungie (Nome#1234) o il numero del suo account Destiny.
const same = (s) => { const o = config.siteOwner.toLowerCase(); return !!o && !!s && [s.user?.name, s.membership?.membershipId].some(x => String(x || '').toLowerCase() === o); };
export const isOwner = (session, local) => config.siteOwner ? same(session) : local;

export function linkShops(session, local) {
  if (!isOwner(session, local)) return 'Solo il proprietario del sito può collegare i negozi.';
  if (!session.refresh) return 'Bungie non ha dato il token di rinnovo: l’applicazione deve essere di tipo Confidential.';
  load();
  state.session = own(session); state.lost = false; state.error = null; next = 0;
  save();
  return '';
}
export function unlinkShops() { load(); state.session = null; state.snap = null; state.lost = false; save(); }

const pub = (store, it, o) => ({
  shot: store.getDef('DestinyInventoryItemDefinition', it.hash)?.screenshot || '', ...(it.itemType === 2 && it.base && { total: Object.values(it.base).reduce((n, x) => n + (Number(x?.value ?? x) || 0), 0) }),
  hash: it.hash, name: it.name, icon: it.icon, type: it.type, itemType: it.itemType, tierType: it.tierType, classType: it.classType ?? 3,
  grade: it.grade || null, plugs: it.plugs || [], perks: (it.perks || []).filter(x => x.cat === 'frames').map(x => x.name), costs: o.costs,
});
const best = (it) => (it.tierType === 6 ? -1 : it.itemType === 3 ? (GRADES.indexOf(it.grade?.g) + 1 || 9) : 10);

// Una voce per venditore, con le offerte di tutti i personaggi insieme (le armature cambiano con la classe).
export function shopsFrom(store, sales) {
  const by = new Map(), xur = resets().xurHere;
  for (const v of sales) {
    const { list, info } = offers(store, v, true);
    for (const it of list) {
      const o = info.get(it.instanceId), isXur = XUR_ALL.includes(Number(o.vendor));
      if (isXur && !xur) continue;
      const id = isXur ? 'xur' : o.vendor, def = store.getDef(VENDOR, Number(o.vendor))?.displayProperties;
      if (!by.has(id)) by.set(id, { id, name: isXur ? 'Xûr' : def?.name || 'Venditore', icon: def?.smallTransparentIcon || def?.icon || '', change: null, items: new Map() });
      const shop = by.get(id), at = v.vendors?.data?.[o.vendor]?.nextRefreshDate, key = `${it.hash}|${(it.plugs || []).map(p => p.hash).join()}`;
      if (isXur) shop.change = resets().xurChange;
      else if (at && new Date(at) - Date.now() < 30 * 864e5) shop.change = at; // chi non cambia mai ha una data lontanissima
      // Le armature si contano una volta per nome: le statistiche a caso non sono un altro oggetto.
      // Tra copie con lo stesso nome resta quella con più statistiche.
      const at2 = it.itemType === 2 ? it.name : key, item = pub(store, it, o), had = shop.items.get(at2);
      if (!had || (item.total || 0) > (had.total || 0)) shop.items.set(at2, item);
    }
  }
  return [...by.values()].filter(s => s.items.size).map(s => ({ ...s, items: [...s.items.values()].sort((a, b) => best(a) - best(b) || a.name.localeCompare(b.name)) }))
    .sort((a, b) => (b.id === 'xur') - (a.id === 'xur'));
}
// Le attività senza progressi: "fatta" riguarda l'account del proprietario.
const weekFrom = (store, lists) => {
  const acts = [...new Map(lists.flatMap(l => activitiesOf(store, l)).map(a => [a.activity, a])).values()];
  return activityWeek(store, null, { activities: acts }).activities.map(({ hash, name, art, tag }) => ({ activity: hash, name, image: art, tag: /^Cala/.test(tag) ? 'Cala la Notte' : 'In evidenza' }));
};

// Tutto quello che il gioco propone adesso, con le ricompense: per la pagina Rotazioni.
const offerFrom = (store, lists) => {
  const by = new Map();
  for (const a of lists.flatMap(l => activitiesOf(store, l, 60))) {
    const d = store.getDef('DestinyActivityDefinition', a.activity), key = `${a.type}|${a.name}`, had = by.get(key);
    const rewards = [...new Map([...(had?.rewards || []), ...a.rewards].map(r => [r.hash, { hash: r.hash, name: r.name, icon: r.icon, itemType: r.itemType, tierType: r.tierType }])).values()];
    by.set(key, { activity: a.activity, name: a.name, full: d?.displayProperties?.name || a.name, type: a.type, focused: a.focused || !!had?.focused, pvp: !!d?.isPvP, image: /placeholder/.test(d?.pgcrImage || 'placeholder') ? '' : d.pgcrImage, rewards });
  }
  return [...by.values()].sort((a, b) => b.focused - a.focused || a.type.localeCompare(b.type) || a.name.localeCompare(b.name));
};
const snapshot = (store, sales, lists) => { const shops = shopsFrom(store, sales); return { shops, stock: otherStock(store, sales, shops), activities: weekFrom(store, lists), offer: offerFrom(store, lists) }; };

let next = 0, busy = null;
export function refreshShops(store) {
  load();
  const now = Date.now(), snap = state.snap;
  if (!store || !state.session || busy || now < next || (snap && now < snap.until && now - snap.at < AGAIN)) return busy;
  const session = state.session;
  busy = (async () => {
    try {
      const m = session.membership, until = new Date(resets(now).daily).getTime() + SETTLE;
      const raw = await bungie(session, `/Platform/Destiny2/${m.membershipType}/Profile/${m.membershipId}/?components=200,204`);
      const ids = Object.keys(raw.characters?.data || {}), sales = [];
      session.vendors = {}; // vendorSales tiene in memoria le vetrine: qui si vogliono fresche
      for (const id of ids) sales.push(await vendorSales(store, session, id));
      const missing = sales.reduce((n, s) => n + (s.missing || 0), 0);
      if (state.session !== session) return; // nel frattempo è stato scollegato
      state.snap = { at: now, until, ...snapshot(store, sales, ids.map(id => raw.characterActivities?.data?.[id]?.availableActivities)) };
      state.error = null; next = missing ? now + RETRY : 0;
      if (missing) state.snap.at = 0; // si riprova: qualche venditore non ha risposto
      session.vendors = {};
      save();
      console.log(`Negozi: ${state.snap.shops.length} venditori letti`);
    } catch (e) {
      state.error = e.code === 5 ? 'Le API di Bungie sono in manutenzione.' : e.message; next = Date.now() + RETRY;
      console.error('Negozi non letti:', state.error);
    } finally { busy = null; }
  })();
  return busy;
}

// Quello che vedono tutti. Passato il reset le vetrine vecchie non valgono più: meglio niente che sbagliate.
export function publicShops(store, { owner = false, demo = false } = {}) {
  load();
  const fresh = state.snap && Date.now() < state.snap.until ? state.snap : null;
  let out = { shops: fresh?.shops || [], stock: fresh?.stock || {}, activities: fresh?.activities || [], offer: fresh?.offer || [], updated: fresh?.at ? new Date(fresh.at).toISOString() : null };
  if (!fresh && demo) {
    const raw = JSON.parse(fs.readFileSync(config.demoProfile, 'utf8'));
    out = { ...snapshot(store, raw.demoVendors ? [raw.demoVendors] : [], Object.values(raw.characterActivities?.data || {}).map(c => c.availableActivities)), updated: null, demo: true };
  }
  return { ...out, ...(owner && { owner: { linked: !!state.session, lost: state.lost, error: state.error } }) };
}
