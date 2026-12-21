// "Cosa faccio oggi": quello che cambia ogni giorno e ogni settimana.
// Parte pubblica (serve solo la chiave API): incursioni della settimana e Xûr.
// Parte personale (serve l'accesso): attività in evidenza per il personaggio, cosa è già fatto, armi in vendita, imprese in scadenza.
import { config } from './config.js';
import { bungie } from './auth.js';
import { buildPlayer, isPerkPlug } from './player.js';

const ITEM = 'DestinyInventoryItemDefinition';
const XUR = 2190858386;
// Venditori con armi che ruotano. Quelli con elenchi fissi (monumento, equipaggiamento storico…) non dicono niente su "oggi".
const VENDORS = [672118013, 153857624, 69482069, 3603221665, 248695599, 895295461, 765357505, 350061650, 3751514131, 537912098];
const PUBLIC_MS = 10 * 60e3, VENDOR_MS = 5 * 60e3;
const HOUR = 3600e3, DAY = 24 * HOUR;

// Reset: ogni giorno alle 17:00 UTC, quello settimanale il martedì. Xûr c'è dal venerdì al martedì, sempre alle 17:00 UTC.
function nextReset(now, weekday = null) {
  const d = new Date(now);
  d.setUTCHours(17, 0, 0, 0);
  while (d.getTime() <= now || (weekday != null && d.getUTCDay() !== weekday)) d.setUTCDate(d.getUTCDate() + 1);
  return d.getTime();
}
export function resets(now = Date.now()) {
  const leaves = nextReset(now, 2), arrives = nextReset(now, 5);
  return {
    daily: new Date(nextReset(now)).toISOString(), weekly: new Date(leaves).toISOString(),
    xurHere: leaves < arrives, xurChange: new Date(Math.min(leaves, arrives)).toISOString(),
  };
}

async function publicGet(urlPath) {
  const res = await fetch(config.bungieBase + '/Platform' + urlPath, { headers: { 'X-API-Key': config.apiKey }, signal: AbortSignal.timeout(15e3) });
  const body = await res.json().catch(() => ({}));
  if (body.ErrorCode !== 1) throw new Error(body.ErrorCode === 5 ? 'API di Bungie in manutenzione' : body.Message || `Bungie HTTP ${res.status}`);
  return body.Response;
}

let cache = null, pending = null; // { at, weekly, milestones, vendors }
async function publicRaw() {
  if (cache && Date.now() - cache.at < PUBLIC_MS && Date.now() < cache.until) return cache;
  pending ||= (async () => {
    try {
      const [milestones, vendors] = await Promise.all([
        publicGet('/Destiny2/Milestones/'),
        publicGet('/Destiny2/Vendors/?components=400,402').catch(() => null), // senza Xûr può mancare: il resto vale lo stesso
      ]);
      cache = { at: Date.now(), until: nextReset(Date.now()), milestones, vendors };
      return cache;
    } finally { pending = null; }
  })();
  return pending;
}

const itemCard = (store, hash) => {
  const e = store.entry(ITEM, hash >>> 0);
  return e?.name ? { hash: e.id, name: e.name, icon: e.icon, type: e.type_name, tierType: e.tier_type, itemType: e.item_type } : null;
};
const costsOf = (store, sale) => (sale.costs || []).map(c => ({ ...itemCard(store, c.itemHash), quantity: c.quantity })).filter(c => c.name);

function raids(store, milestones) {
  return Object.values(milestones || {}).filter(m => m.activities?.length).map(m => {
    const def = store.getDef('DestinyMilestoneDefinition', m.milestoneHash);
    const first = m.activities[0];
    const act = store.getDef('DestinyActivityDefinition', first.activityHash);
    const challenges = [...new Set(m.activities.flatMap(a => a.challengeObjectiveHashes || []))].map(h => {
      const o = store.getDef('DestinyObjectiveDefinition', h);
      return o?.displayProperties?.description || o?.progressDescription || o?.displayProperties?.name || '';
    }).filter(Boolean);
    return {
      milestone: String(m.milestoneHash), activity: String(first.activityHash >>> 0),
      name: def?.displayProperties?.name || act?.displayProperties?.name || '', description: def?.displayProperties?.description || '',
      icon: def?.displayProperties?.icon || act?.displayProperties?.icon || '', image: act?.pgcrImage || '',
      // Tutte le incursioni compaiono ogni settimana: in evidenza sono solo quelle con una sfida settimanale.
      featured: m.activities.some(a => a.challengeObjectiveHashes?.length), challenges,
      versions: m.activities.map(a => store.getDef('DestinyActivityDefinition', a.activityHash)?.displayProperties?.name).filter(Boolean),
      end: m.endDate || null,
    };
  }).filter(r => r.name).sort((a, b) => b.featured - a.featured || a.name.localeCompare(b.name));
}

function xurStock(store, vendors) {
  const sales = Object.values(vendors?.sales?.data?.[XUR]?.saleItems || {});
  const seen = new Set();
  return sales.map(s => {
    const it = itemCard(store, s.itemHash);
    // Fuori le voci di menu ("Strane offerte aggiuntive"): non hanno un prezzo né un tipo.
    if (!it?.type || !s.costs?.length || seen.has(it.hash)) return null;
    seen.add(it.hash);
    return { ...it, classType: store.getDef(ITEM, s.itemHash)?.classType ?? 3, costs: costsOf(store, s) };
  }).filter(Boolean);
}

export async function publicToday(store) {
  const r = resets();
  const out = { resets: r, raids: [], xur: { here: r.xurHere, change: r.xurChange, items: [] }, error: null };
  if (!config.apiKey) return { ...out, error: 'Le rotazioni richiedono una chiave API di Bungie (BUNGIE_API_KEY nel .env).' };
  try {
    const raw = await publicRaw();
    out.raids = raids(store, raw.milestones);
    if (r.xurHere) out.xur.items = xurStock(store, raw.vendors);
    out.updated = new Date(raw.at).toISOString();
  } catch (e) { out.error = `Rotazioni non disponibili: ${e.message}`; }
  return out;
}

// ---------- parte personale ----------

// Attività con una sfida o messe in evidenza da Bungie per questo personaggio, una voce per nome.
function activitiesOf(store, list) {
  const by = new Map();
  for (const a of list || []) {
    const challenges = (a.challenges || []).map(c => c.objective).filter(o => o && o.visible !== false);
    if (a.isVisible === false || !(a.isFocusedActivity || challenges.length)) continue;
    const def = store.getDef('DestinyActivityDefinition', a.activityHash);
    const full = def?.displayProperties?.name;
    if (!full) continue;
    const name = def.originalDisplayProperties?.name || full.split(':')[0];
    const type = store.getDef('DestinyActivityTypeDefinition', def.activityTypeHash)?.displayProperties?.name || '';
    const key = `${type}|${name}`;
    if (!by.has(key)) by.set(key, { activity: String(a.activityHash >>> 0), name, type, icon: /missing_icon/.test(def.displayProperties.icon) ? '' : def.displayProperties.icon || '', focused: false, objectives: new Map(), rewards: new Map() });
    const e = by.get(key);
    e.focused ||= !!a.isFocusedActivity;
    for (const o of challenges) {
      const od = store.getDef('DestinyObjectiveDefinition', o.objectiveHash);
      e.objectives.set(o.objectiveHash, {
        label: od?.displayProperties?.name || od?.progressDescription || od?.displayProperties?.description || 'Sfida', progress: o.progress ?? 0,
        total: o.completionValue || od?.completionValue || 1, complete: !!o.complete,
      });
    }
    for (const r of a.visibleRewards || []) for (const x of r.rewardItems || []) {
      const it = itemCard(store, x.itemQuantity?.itemHash ?? x.itemHash ?? 0);
      if (it) e.rewards.set(it.hash, it);
    }
  }
  return [...by.values()].map(e => {
    const objectives = [...e.objectives.values()];
    // Le sfide senza un testo proprio ("Sfida 0/1") contano per sapere se è fatta, ma non dicono niente: non si mostrano.
    const shown = [...new Map(objectives.filter(o => o.label !== 'Sfida' || o.total > 1).map(o => [o.label, o])).values()];
    return { ...e, objectives: shown, rewards: [...e.rewards.values()].slice(0, 8), done: objectives.length > 0 && objectives.every(o => o.complete) };
  }).sort((a, b) => a.done - b.done || b.focused - a.focused || a.name.localeCompare(b.name)).slice(0, 24);
}

// Avanzamento settimanale per pietra miliare: sfide e fasi, sulla versione dell'attività in cui si è più avanti.
function weeklyOf(milestones) {
  const out = {};
  for (const [hash, m] of Object.entries(milestones || {})) {
    const best = (list, isDone) => list.map(l => ({ done: l.filter(isDone).length, total: l.length }))
      .sort((a, b) => b.done - a.done || b.total - a.total)[0] || { done: 0, total: 0 };
    const acts = m.activities || [];
    out[hash] = {
      challenges: best(acts.map(a => a.challenges || []), c => c.objective?.complete),
      phases: best(acts.map(a => a.phases || []), p => p.complete),
    };
  }
  return out;
}

async function vendorWeapons(store, session, characterId) {
  session.vendors ||= {};
  let v = session.vendors[characterId];
  if (!v || Date.now() - v.at > VENDOR_MS || Date.now() > v.until) {
    const m = session.membership;
    const data = await bungie(session, `/Platform/Destiny2/${m.membershipType}/Profile/${m.membershipId}/Character/${characterId}/Vendors/?components=305,400,402`);
    v = session.vendors[characterId] = { at: Date.now(), until: nextReset(Date.now()), data };
  }
  const { vendors, sales, itemComponents } = v.data;
  return VENDORS.filter(h => vendors?.data?.[h]?.enabled !== false && sales?.data?.[h]).map(h => {
    const def = store.getDef('DestinyVendorDefinition', h);
    const seen = new Set();
    const items = Object.entries(sales.data[h].saleItems || {}).map(([index, s]) => {
      const it = itemCard(store, s.itemHash);
      if (!it || it.itemType !== 3 || it.tierType < 5 || seen.has(it.hash)) return null;
      seen.add(it.hash);
      const sockets = itemComponents?.[h]?.sockets?.data?.[index]?.sockets || [];
      it.plugs = sockets.map((x, i) => x.plugHash && x.isEnabled !== false ? { i, hash: String(x.plugHash >>> 0) } : null).filter(Boolean);
      it.perks = it.plugs.map(p => store.entry(ITEM, p.hash)).filter(isPerkPlug).map(e => ({ hash: e.id, name: e.name, icon: e.icon }));
      it.costs = costsOf(store, s);
      return it;
    }).filter(Boolean);
    return { hash: String(h), name: def?.displayProperties?.name || '', icon: def?.displayProperties?.icon || '', items };
  }).filter(v => v.items.length);
}

export async function personalToday(store, session, raw, characterId) {
  const player = buildPlayer(store, raw);
  const c = player.characters.find(x => x.id === characterId) || player.characters[0];
  if (!c) return { characters: [], character: null };
  const now = Date.now();
  const pursuits = [...c.bounties, ...c.quests].map(p => {
    const objs = p.objectives || [];
    // Quanto manca: media degli obiettivi, ognuno al massimo 100%.
    const ratio = objs.length ? objs.reduce((s, o) => s + (o.complete ? 1 : Math.min(1, o.progress / (o.total || 1))), 0) / objs.length : 0;
    return { hash: p.hash, name: p.name, icon: p.icon, expires: p.expires || null, objectives: objs, ratio, ready: objs.length > 0 && objs.every(o => o.complete) };
  }).filter(p => !p.expires || new Date(p.expires).getTime() > now);
  const out = {
    characters: player.characters.map(x => ({ id: x.id, className: x.className, light: x.light })), character: c.id,
    ready: pursuits.filter(p => p.ready),
    expiring: pursuits.filter(p => !p.ready && p.expires && new Date(p.expires).getTime() - now < DAY).sort((a, b) => new Date(a.expires) - new Date(b.expires)),
    almost: pursuits.filter(p => !p.ready && p.ratio >= .6 && !(p.expires && new Date(p.expires).getTime() - now < DAY)).sort((a, b) => b.ratio - a.ratio).slice(0, 6),
    activities: activitiesOf(store, raw.characterActivities?.data?.[c.id]?.availableActivities),
    weekly: weeklyOf(raw.characterProgressions?.data?.[c.id]?.milestones),
    owned: [...new Set([...player.vault, ...player.characters.flatMap(x => [...x.weapons, ...x.armor, ...x.carried])]
      .filter(it => it.tierType === 6).map(it => it.name))],
    vendors: [], vendorsError: null,
  };
  if (session) {
    try { out.vendors = await vendorWeapons(store, session, c.id); } catch (e) { out.vendorsError = e.message; }
  }
  return out;
}
