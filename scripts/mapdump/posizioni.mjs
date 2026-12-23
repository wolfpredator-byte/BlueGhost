// Calcola le posizioni sulle mappe dalle coordinate del gioco e le scrive in content/map-auto.json. Istruzioni nel README.
// Uso: node scripts/mapdump/posizioni.mjs <luoghi.bin, da "mapdump.exe tabella"> <collezionabili.txt, da "mapdump.exe raccolta" e serie.mjs>
// Con "--hash" al posto dei file stampa gli hash da cercare con "raccolta".
import fs from 'node:fs';
import { Store } from '../../server/db.js';
import { readPointer } from '../../server/manifest.js';
import { mapItems, mapDest } from '../../server/maps.js';

// Come passare dal mondo (metri) all'immagine: rotazione, pixel per metro, origine. Ricavati sovrapponendo alla mappa
// la geometria del gioco vista dall'alto. Il Cosmodromo è agganciato alle icone di una registrazione del gioco (16 su 16 entro 3 pixel).
const FIT = {
  zme: [0, 1.0845, 1170, 1687], luna: [0, 1.095, 818, 1265], nessus: [0, 1.003, 795, 780], europa: [270, 1.0613, 1351, 1231],
  'citta-sognante': [0, 1.235, 1884, 1162], tronomondo: [270, 1.092, 2175, 1661], neomuna: [0, .995, 1518, 1261],
  'pallido-cuore': [90, 1.4544, 3750, 2309], kepler: [0, 1.41, 1555, 991], torre: [0, 4.7727, 1505, 1457], frontiera: [0, 5.54, 1876, 1036], cosmodromo: [270, 2.1429, 2361, 2113],
};
// Solo qui le attività senza coordinate si possono stimare dal Direttore: altrove lo scarto cambia troppo da una all'altra.
const ESTIMATE = ['luna', 'europa'];
const DIFFICULTY = /( \(modalità epica\))?(: (Standard|Normale|Leggenda|Avanzata|Adepto|Esperto|Maestro|Gran Maestro|Contesa))?$/;
const EVENTS = /^(Evento pubblico|Forza d'assalto vex|Attività sospetta delle cerchie|Altari del Tormento|Pellegrinaggio del parassita)/;
const SECTORS = 3142056444, CHESTS = 1697465175;
// Liste i cui oggetti nei file stanno tutti insieme: sono gli espositori, non i posti dove si raccolgono.
const SHOWN_TOGETHER = [3048564473, 3373333905];
const OTHER_SPACE = 200; // metri sopra o sotto il resto della mappa: è l'interno di un'incursione o di una missione

const store = new Store(readPointer());
if (process.argv[2] === '--hash') {
  console.log(store.world.prepare('SELECT json FROM DestinyChecklistDefinition').all().flatMap(r => JSON.parse(r.json).entries || []).filter(e => !e.locationHash).map(e => e.hash >>> 0).join('\n'));
  process.exit();
}
const finds = new Map(fs.readFileSync(process.argv[3], 'utf8').split('\n').filter(Boolean).map(l => l.trim().split(' ')).map(([h, x, y, z]) => [Number(h), [+x, +y, +z]]));
const b = fs.readFileSync(process.argv[2]);
const defs = new Map(store.world.prepare('SELECT json FROM DestinyLocationDefinition').all().map(r => JSON.parse(r.json)).map(d => [d.hash >>> 0, d]));
// Tabella: hash, numero di versioni (+8), puntatore relativo (+16). Ogni versione occupa 64 byte e comincia con x, y, z.
const world = new Map();
for (let i = 0; i + 24 <= b.length; i += 8) {
  const h = b.readUInt32LE(i);
  if (!defs.has(h) || world.has(h)) continue;
  const n = b.readUInt32LE(i + 8), p = i + 32 + b.readUInt32LE(i + 16);
  if (n < 1 || n > 50 || p + n * 64 > b.length) continue;
  world.set(h, Array.from({ length: n }, (_, k) => [b.readFloatLE(p + k * 64), b.readFloatLE(p + k * 64 + 4), b.readFloatLE(p + k * 64 + 8)]));
}
if (world.size < defs.size * .9) throw new Error(`Tabella non riconosciuta: ${world.size} luoghi su ${defs.size}`);

const out = {};
for (const m of mapDest()) {
  const fit = FIT[m.id];
  const place = fit ? (p) => {
    const c = Math.round(Math.cos(fit[0] * Math.PI / 180)), s = Math.round(Math.sin(fit[0] * Math.PI / 180));
    return [Math.round(fit[2] + (p[0] * c - p[1] * s) * fit[1]), Math.round(fit[3] - (p[0] * s + p[1] * c) * fit[1])];
  } : (p) => p.slice(0, 2).map(v => Math.round(v * 10) / 10);
  const inside = (p) => !fit || (p[0] >= 0 && p[1] >= 0 && p[0] <= m.w && p[1] <= m.h);
  const res = { points: {}, guess: {}, names: {}, travel: [], events: [] }, groups = mapItems(store, m.id);
  const keyOf = (group, name) => groups.find(g => g.id === group)?.items.find(i => i.name === name)?.key;
  const sectors = [], here = [];
  for (const [h, list] of world) (defs.get(h).locationReleases || []).forEach((r, i) => { if (r.destinationHash >>> 0 === m.dest && list[i]?.some(v => v)) here.push({ h, r, p: list[i] }); });
  for (const { h, r, p } of here) {
    const at = place(p), name = r.displayProperties?.name;
    if (!inside(at)) continue;
    const vendor = defs.get(h).vendorHash && store.entry('DestinyVendorDefinition', defs.get(h).vendorHash)?.name;
    const act = r.activityHash && store.getDef('DestinyActivityDefinition', r.activityHash), actName = act?.displayProperties?.name?.replace(DIFFICULTY, '');
    if (vendor) { const k = keyOf('venditori', vendor); if (k) res.points[k] ??= at; continue; }
    // Un punto di atterraggio si riconosce dal nome più il punto di arrivo.
    if (name && r.spawnPoint) { if (!res.travel.some(t => t.name === name)) res.travel.push({ key: `t:${h}`, name, at }); continue; }
    if (EVENTS.test(name || '')) { if (!res.events.some(e => Math.hypot(e.at[0] - at[0], e.at[1] - at[1]) < 40)) res.events.push({ key: `e:${h}`, name: name.replace(' (facoltativo)', ''), at }); continue; }
    if (!actName) continue;
    if (store.getDef('DestinyActivityTypeDefinition', act.activityTypeHash)?.displayProperties?.name === 'Settore perduto') sectors.push({ name: actName, p });
    else { const k = keyOf('attivita', actName); if (k) res.points[k] ??= at; }
  }
  for (const list of [CHESTS, SECTORS]) for (const e of store.getDef('DestinyChecklistDefinition', list).entries) {
    const p = e.destinationHash >>> 0 === m.dest && world.get(e.locationHash >>> 0)?.[0];
    if (!p || !inside(place(p))) continue;
    res.points[`c:${e.hash >>> 0}`] = place(p);
  }
  // Collezionabili senza luogo nel manifest: la posizione viene dagli oggetti nelle mappe del gioco.
  const known = [CHESTS, SECTORS].flatMap(l => store.getDef('DestinyChecklistDefinition', l).entries).filter(e => e.destinationHash >>> 0 === m.dest).map(e => world.get(e.locationHash >>> 0)?.[0][2]);
  const heights = (known.length ? known : here.map(x => x.p[2])).filter(Number.isFinite), low = Math.min(...heights) - OTHER_SPACE, high = Math.max(...heights) + OTHER_SPACE;
  let away = 0;
  for (const g of groups) if (!SHOWN_TOGETHER.includes(Number(g.id.slice(1)))) for (const i of g.items) {
    const p = i.key.startsWith('c:') && !res.points[i.key] && finds.get(Number(i.key.slice(2)));
    if (p && p[2] > low && p[2] < high && inside(place(p))) res.points[i.key] = place(p); else if (p) away++;
  }
  // Il nome del settore perduto c'è solo nell'attività a punti: la associo all'ingresso più vicino.
  const entrances = store.getDef('DestinyChecklistDefinition', SECTORS).entries.filter(e => e.destinationHash >>> 0 === m.dest && world.has(e.locationHash >>> 0));
  for (const s of sectors) {
    const near = entrances.map(e => [e, Math.hypot(...world.get(e.locationHash >>> 0)[0].slice(0, 2).map((v, i) => v - s.p[i]))]).sort((x, y) => x[1] - y[1])[0];
    if (near && near[1] < 60) res.names[`c:${near[0].hash >>> 0}`] = s.name;
  }
  if (ESTIMATE.includes(m.id)) {
    const acts = groups.find(g => g.id === 'attivita')?.items || [], med = (l) => l.sort((x, y) => x - y)[l.length >> 1];
    // Qui valgono anche le missioni che non stanno nell'elenco: servono solo a misurare lo scarto.
    const byName = new Map(here.map(x => [store.getDef('DestinyActivityDefinition', x.r.activityHash)?.displayProperties?.name?.replace(DIFFICULTY, ''), place(x.p)]));
    const ref = [];
    for (const g of store.getDef('DestinyDestinationDefinition', m.dest).activityGraphEntries || []) for (const n of store.getDef('DestinyActivityGraphDefinition', g.activityGraphHash)?.nodes || []) for (const a of n.activities || []) {
      const at = byName.get(store.getDef('DestinyActivityDefinition', a.activityHash)?.displayProperties?.name?.replace(DIFFICULTY, ''));
      if (at) ref.push([at[0] - n.position.x, at[1] - n.position.y]);
    }
    const dx = med(ref.map(r => r[0])), dy = med(ref.map(r => r[1]));
    for (const a of acts) { const at = a.g && [Math.round(a.g[0] + dx), Math.round(a.g[1] + dy)]; if (at && !res.points[a.key] && inside(at)) res.guess[a.key] = at; }
  }
  if (!fit) { res.world = true; }
  for (const k of ['guess', 'names', 'travel', 'events']) if (!Object.keys(res[k]).length) delete res[k];
  out[m.id] = res;
  console.log(m.id.padEnd(16), 'punti', Object.keys(res.points).length, 'altrove', away, 'stimati', Object.keys(res.guess || {}).length, 'atterraggi', res.travel?.length || 0, 'eventi', res.events?.length || 0, 'nomi', Object.values(res.names || {}).join(', '));
}
// Una riga per punto: le differenze tra un aggiornamento e l'altro si leggono bene.
fs.writeFileSync('content/map-auto.json', JSON.stringify(out, null, 1).replace(/\[\s+(-?[\d.]+),\s+(-?[\d.]+)\s+\]/g, '[$1, $2]') + '\n');
