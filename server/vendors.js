// Pagina Venditori (#/venditori): chi vende in gioco, dove sta e, se il sito ha il suo accesso (shops.js), cosa vende adesso.
import { costsOf } from './today.js';

const ITEM = 'DestinyInventoryItemDefinition', DEF = 'DestinyVendorDefinition';
export const XUR_ID = '2190858386';
// Nel manifest ci sono oltre cento "venditori" che sono menu, terminali e schermate: qui solo i personaggi, zona per zona.
const PLACES = [
  ['Torre', [2190858386, 672118013, 69482069, 3603221665, 248695599, 350061650, 765357505, 895295461, 2255782930, 3361454721, 3347378076, 1976548992]],
  ['Destinazioni', [396892126, 1816541247, 1576276905, 1616085565, 1841717884, 2531198101, 4254652401, 2384113223, 1021220385, 1664326810, 3352059696, 1857431946, 1054786807, 1305220558, 1499949918, 1664442954, 3431983428]],
];

export function vendorList(store) {
  return store._vendorList ??= PLACES.map(([label, list]) => ({ label, vendors: list.map(h => {
    const d = store.getDef(DEF, h), p = d?.displayProperties;
    if (!p?.name) return null;
    return { id: String(h), name: p.name, role: p.subtitle || '', about: p.description || '', icon: p.smallTransparentIcon || p.mapIcon || '', image: p.largeIcon || '',
      place: label === 'Torre' ? 'La Torre' : store.getDef('DestinyDestinationDefinition', d.locations?.[0]?.destinationHash)?.displayProperties?.name || '' };
  }).filter(Boolean) }));
}

// Quello che non è un'arma o un'armatura con i suoi perk (materiali, engrammi, taglie…). Le missioni no: dipendono da dove è arrivato l'account del sito.
export function otherStock(store, sales, shops) {
  const ids = new Set(PLACES.flatMap(([, l]) => l.map(String))), out = {};
  for (const v of sales) for (const [h, s] of Object.entries(v.sales?.data || {})) {
    if (!ids.has(h) || h === XUR_ID) continue;
    const have = new Set((shops.find(x => x.id === h)?.items || []).flatMap(i => [i.hash, i.name])), list = out[h] ||= new Map();
    for (const sale of Object.values(s.saleItems || {})) {
      const e = store.entry(ITEM, sale.itemHash >>> 0);
      if (!e?.name || !e.icon || [12, 15].includes(e.item_type) || have.has(e.id) || have.has(e.name) || list.has(e.name) || list.size >= 60) continue;
      list.set(e.name, { hash: e.id, name: e.name, icon: e.icon, type: e.type_name || '', itemType: e.item_type, tierType: e.tier_type, classType: 3, costs: costsOf(store, sale), perks: [], plugs: [], grade: null });
    }
  }
  return Object.fromEntries(Object.entries(out).map(([h, m]) => [h, [...m.values()]]).filter(([, l]) => l.length));
}
