// Mappe delle destinazioni. Le immagini vengono dai file del gioco (data/maps, vedi README) e non dal manifest;
// nomi, collezionabili, venditori e attività sì. Le posizioni messe con l'editor stanno in content/map-points.json.
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';

const DEST = 'DestinyDestinationDefinition';
const POINTS = path.resolve('content/map-points.json');
// Larghezza e altezza sono quelle dell'immagine: le posizioni sono in pixel dall'angolo in alto a sinistra.
const MAPS = [
  { id: 'zme', name: 'Zona Morta Europea', dest: 697502628, w: 2710, h: 2377 },
  { id: 'cosmodromo', name: 'Cosmodromo', dest: 3990611421, w: 3038, h: 3339 },
  { id: 'luna', name: 'Luna', dest: 677774031, w: 2100, h: 2445, lists: [1856270404, 1912364094] },
  { id: 'nessus', name: 'Nessus', dest: 3607432451, w: 2499, h: 1791 },
  { id: 'europa', name: 'Europa', dest: 1729879943, w: 3652, h: 2911, lists: [2568476210, 817948795, 1885088224] },
  { id: 'citta-sognante', name: 'Città Sognante', dest: 1416096592, w: 2829, h: 2421, lists: [2609997025, 2726513366, 1297424116] },
  { id: 'tronomondo', name: 'Tronomondo di Savathûn', dest: 2244580325, w: 3950, h: 2855, lists: [3089927156, 3373333905] },
  { id: 'neomuna', name: 'Neomuna', dest: 2481646875, w: 2897, h: 2415, lists: [703136805, 1793940260] },
  { id: 'pallido-cuore', name: 'Pallido Cuore', dest: 3998251206, w: 8700, h: 3088, lists: [2844537300, 3048564473, 3430812784, 626486626] },
  { id: 'kepler', name: 'Kepler', dest: 4076196532, w: 3466, h: 3182, lists: [2526495740, 1062690000] },
  { id: 'torre', name: 'La Torre', dest: 1737926756, w: 3500, h: 2333 },
];
const SECTORS = 3142056444;
const LISTS_BY_DEST = [1697465175, SECTORS]; // forzieri della regione e settori perduti: ogni voce dice la sua destinazione
const ACTIVITY_KINDS = /^(Assalto|Incursione|Segreta|Missione esotica|Caccia all'incubo|Caccia all'impero|Settore perduto)$/;
// La stessa attività compare una volta per difficoltà: sulla mappa ne basta una.
const DIFFICULTY = /( \(modalità epica\))?(: (Standard|Normale|Avanzata|Esperto|Maestro|Gran Maestro|Contesa))?$/;
const CUSTOM_KINDS = { viaggio: 'Viaggio rapido', evento: 'Evento pubblico', segreto: 'Segreto', altro: 'Altro' };

let points = null;
const loadPoints = () => {
  // Un file rovinato dà errore invece di passare per vuoto: al primo salvataggio si perderebbero tutti i punti.
  points ??= fs.existsSync(POINTS) ? JSON.parse(fs.readFileSync(POINTS, 'utf8')) : {};
  return points;
};
const ofMap = (id) => { const p = loadPoints()[id] || {}; return { points: { ...p.points }, custom: (p.custom || []).map(c => ({ ...c })) }; };
const imageOf = (m) => {
  const st = fs.statSync(path.join(config.dataDir, 'maps', `${m.id}.jpg`), { throwIfNoEntry: false });
  return st ? `/maps/${m.id}.jpg?v=${Math.round(st.mtimeMs)}` : null; // la versione evita che il browser mostri l'immagine vecchia
};

const built = new WeakMap(); // le voci cambiano solo con il manifest
function groupsOf(store, m) {
  let cache = built.get(store);
  if (!cache) {
    // Venditori attivi con le loro destinazioni: la tabella è grande, si legge una volta sola.
    const vendors = [];
    for (const r of store.world.prepare('SELECT json FROM DestinyVendorDefinition').iterate()) {
      const d = JSON.parse(r.json), name = d.displayProperties?.name;
      if (d.enabled && name && d.displayProperties.subtitle && d.locations?.length) vendors.push({ hash: d.hash >>> 0, name, dests: d.locations.map(l => l.destinationHash >>> 0) });
    }
    built.set(store, cache = { vendors, maps: new Map() });
  }
  if (cache.maps.has(m.id)) return cache.maps.get(m.id);
  const groups = [];
  const add = (id, label, items) => { if (items.length) groups.push({ id, label, items }); };
  const unique = (list) => [...new Map(list.map(i => [i.name, i])).values()];

  const dest = store.getDef(DEST, m.dest);
  add('zone', 'Zone', unique((dest?.bubbles || []).filter(b => b.displayProperties?.name && b.displayProperties.name !== 'LIMITATA')
    .map(b => ({ key: `z:${b.hash >>> 0}`, name: b.displayProperties.name }))));
  add('venditori', 'Venditori', unique(cache.vendors.filter(v => v.dests.includes(m.dest))
    .map(v => ({ key: `v:${v.hash}`, name: v.name, link: `#/d/DestinyVendorDefinition/${v.hash}` }))));

  // Attività: "g" è la posizione sullo schermo del gioco secondo Bungie. La pagina la converte quando ne ha due di riferimento.
  const acts = [];
  for (const g of new Set((dest?.activityGraphEntries || []).map(x => x.activityGraphHash))) {
    for (const n of store.getDef('DestinyActivityGraphDefinition', g)?.nodes || []) for (const a of n.activities || []) {
      const e = store.entry('DestinyActivityDefinition', a.activityHash), name = (e?.base_name || e?.name || '').replace(DIFFICULTY, '');
      if (name && ACTIVITY_KINDS.test(e.type_name || '')) acts.push({ key: `a:${name}`, name, kind: e.type_name, g: [n.position.x, n.position.y], link: `#/d/DestinyActivityDefinition/${e.id}` });
    }
  }
  add('attivita', 'Attività', unique(acts));

  for (const h of [...LISTS_BY_DEST, ...(m.lists || [])]) {
    const d = store.getDef('DestinyChecklistDefinition', h), byDest = LISTS_BY_DEST.includes(h);
    if (!d) continue;
    add(`l${h}`, d.displayProperties?.name || 'Collezionabili', (d.entries || []).filter(e => !byDest || e.destinationHash === m.dest).map((e, i) => ({
      key: `c:${e.hash >>> 0}`, name: byDest ? `${h === SECTORS ? 'Settore perduto' : 'Forziere'} ${i + 1}` : e.displayProperties?.name || `${d.displayProperties?.name} ${i + 1}`,
    })));
  }
  cache.maps.set(m.id, groups);
  return groups;
}

export function mapList(store) {
  return MAPS.map(m => {
    const p = ofMap(m.id), items = groupsOf(store, m).flatMap(g => g.items);
    return { id: m.id, name: m.name, image: imageOf(m), placed: items.filter(i => p.points[i.key]).length + p.custom.length, total: items.length };
  });
}

export function mapData(store, id, canEdit) {
  const m = MAPS.find(x => x.id === id);
  if (!m) return null;
  const p = ofMap(id);
  const groups = groupsOf(store, m).map(g => ({ ...g, items: g.items.map(i => ({ ...i, at: p.points[i.key] || null })) }));
  for (const [kind, label] of Object.entries(CUSTOM_KINDS)) {
    const items = p.custom.filter(c => c.kind === kind).map(c => ({ key: `x:${c.id}`, name: c.name, at: c.at }));
    if (items.length) groups.push({ id: `x-${kind}`, label, items });
  }
  return { id, name: m.name, w: m.w, h: m.h, image: imageOf(m), groups, canEdit, kinds: CUSTOM_KINDS };
}

const bad = (msg) => Object.assign(new Error(msg), { status: 400 });

// Salva, sposta o toglie (at: null) un punto. Con { name, kind } ne crea uno nuovo che il manifest non conosce.
export function savePoint(store, id, body) {
  const m = MAPS.find(x => x.id === id);
  if (!m) throw Object.assign(new Error('Mappa sconosciuta'), { status: 404 });
  let pos = null;
  if (body?.at !== null) {
    pos = Array.isArray(body?.at) ? body.at.map(v => Math.round(Number(v))) : [];
    if (pos.length !== 2 || !pos.every(Number.isFinite) || pos[0] < 0 || pos[1] < 0 || pos[0] > m.w || pos[1] > m.h) throw bad('Posizione fuori dalla mappa');
  }
  const entry = ofMap(id);
  let key = String(body.key || '');
  if (!key) {
    const name = String(body.name || '').trim().slice(0, 80);
    if (!name || !Object.hasOwn(CUSTOM_KINDS, body.kind) || !pos) throw bad('Servono nome, tipo e posizione');
    const cid = `${Date.now().toString(36)}${entry.custom.length}`;
    entry.custom.push({ id: cid, name, kind: body.kind, at: pos });
    key = `x:${cid}`;
  } else if (key.startsWith('x:')) {
    const i = entry.custom.findIndex(c => `x:${c.id}` === key);
    if (i < 0) throw bad('Punto sconosciuto');
    if (pos) entry.custom[i].at = pos; else entry.custom.splice(i, 1);
  } else {
    if (!groupsOf(store, m).some(g => g.items.some(x => x.key === key))) throw bad('Punto sconosciuto');
    if (pos) entry.points[key] = pos; else delete entry.points[key];
  }
  // Prima un file nuovo, poi lo scambio: se il server si ferma a metà i punti di prima restano.
  const next = { ...loadPoints(), [id]: entry };
  fs.mkdirSync(path.dirname(POINTS), { recursive: true });
  fs.writeFileSync(`${POINTS}.tmp`, JSON.stringify(next, null, 1));
  fs.renameSync(`${POINTS}.tmp`, POINTS);
  points = next;
  return { key, at: pos };
}

// Collezionabili già trovati, dal profilo: { "c:hash": true }. Per le liste di personaggio basta uno dei personaggi.
export function foundOf(raw) {
  const out = {};
  const sources = [raw.profileProgression?.data?.checklists, ...Object.values(raw.characterProgressions?.data || {}).map(c => c.checklists)];
  for (const lists of sources) for (const list of Object.values(lists || {})) for (const [h, done] of Object.entries(list)) if (done) out[`c:${Number(h) >>> 0}`] = true;
  return out;
}
