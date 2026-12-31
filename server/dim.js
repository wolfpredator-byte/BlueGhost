// Una build condivisa con DIM (https://dim.gg/<codice>/<nome>): si legge dall'indirizzo pubblico di DIM e si traduce con il manifest.
// Il link dice quali pezzi usare, ma non i perk delle armi né le statistiche finali: quello che manca lo dice chi legge (public/build-engine.js).
import { weaponInfo, exoticEffect, slotOf } from './builder.js';

const ITEM = 'DestinyInventoryItemDefinition', API = 'https://api.destinyitemmanager.com/loadout_share?shareId=';
const CODE = /^[a-z0-9]{5,12}$/i, KEEP_MS = 3600e3, KEEP_MAX = 200;
const cache = new Map(); // codice -> { at, loadout }
const fail = (status, message) => Object.assign(new Error(message), { status });

async function fetchLoadout(code) {
  const hit = cache.get(code);
  if (hit && Date.now() - hit.at < KEEP_MS) return hit.loadout;
  const res = await fetch(API + code, { signal: AbortSignal.timeout(12e3) }).catch(() => { throw fail(502, 'DIM non risponde. Riprova tra poco.'); });
  if (res.status === 404) throw fail(404, 'DIM non trova questa build: controlla il link.');
  const loadout = res.ok ? (await res.json().catch(() => null))?.loadout : null;
  if (!Array.isArray(loadout?.equipped)) throw fail(502, 'DIM ha risposto in un modo che non riconosco.');
  if (cache.size >= KEEP_MAX) cache.delete(cache.keys().next().value);
  cache.set(code, { at: Date.now(), loadout });
  return loadout;
}

const num = (h) => Number(h) >>> 0;
export async function dimBuild(store, code) {
  if (!CODE.test(code || '')) throw fail(400, 'Link DIM non valido');
  const l = await fetchLoadout(code);
  const entry = (h) => store.entry(ITEM, num(h));
  // Aspetti e frammenti: l'effetto sta nei perk, la descrizione può essere una frase di colore.
  const effect = (h) => { const d = store.getDef(ITEM, num(h)), l = [...new Set((d?.perks || []).map(p => store.getDef('DestinySandboxPerkDefinition', p.perkHash >>> 0)?.displayProperties?.description?.trim()).filter(Boolean))]; return l.join('\n') || (entry(h)?.description || '').trim(); };
  const plugs = (e) => Object.entries(e.socketOverrides || {}).filter(([i, h]) => /^\d+$/.test(i) && num(h))
    .map(([i, h]) => { const p = entry(h); return { i: Number(i), hash: String(num(h)), name: p?.name || '', icon: p?.icon || '', text: effect(h) }; });
  const out = { code, name: String(l.name || 'Build DIM').slice(0, 80), notes: String(l.notes || '').slice(0, 1000), cls: l.classType, weapons: [], armor: [], subclass: null, artifact: null, mods: [] };
  for (const e of l.equipped.slice(0, 40)) {
    const def = store.getDef(ITEM, num(e.hash)), it = entry(e.hash);
    if (!def || !it) continue;
    const base = { hash: String(num(e.hash)), name: it.name, icon: it.icon }, exotic = def.inventory?.tierType === 6;
    if (def.itemType === 3) out.weapons.push({ ...base, slot: slotOf(store, e.hash), type: it.type_name, ...weaponInfo(store, e.hash), effect: exotic ? exoticEffect(store, e.hash) : [] });
    else if (def.itemType === 2) { const set = def.equippingBlock?.equipableItemSetHash; out.armor.push({ ...base, slot: slotOf(store, e.hash), exotic, set: set ? String(num(set)) : '', effect: exotic ? exoticEffect(store, e.hash) : [] }); }
    else if (def.itemType === 16) out.subclass = { ...base, plugs: plugs(e) };
    else if (def.itemType === 28 || def.inventory?.bucketTypeHash === 1506418338) out.artifact = { ...base, plugs: plugs(e) };
  }
  for (const h of (l.parameters?.mods || []).slice(0, 60)) { const p = entry(h); if (p) out.mods.push({ hash: String(num(h)), name: p.name, icon: p.icon, text: (p.description || '').trim() }); }
  return out;
}
