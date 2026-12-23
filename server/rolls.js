// Roll consigliati dalla community: la raccolta "voltron" di 48klocs, la stessa che DIM usa di serie (licenza MIT, testo in NOTICE.md).
// Il file originale pesa 30 MB: si legge a pezzi e si tiene solo il riassunto, in data/rolls.json.
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';
import { gradeRoll } from '../public/roll-grade.js';

const URL_LIST = 'https://raw.githubusercontent.com/48klocs/dim-wish-list-sources/master/voltron.txt';
const FILE = path.join(config.dataDir, 'rolls.json');
const FORMAT = 1;
const ITEM = 'DestinyInventoryItemDefinition';

let data = null; // { format, etag, manifest, weapons: { hash: [{ t, x, pve, pvp, n }] } }
let memo = new WeakMap(); // per ogni Store: consigli già pronti per arma
try {
  const saved = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  if (saved.format === FORMAT) data = saved;
} catch { /* nessuna copia locale ancora */ }

// Cosa dice una nota: per quale modalità è il consiglio e se è tra i migliori. Gli autori usano etichette come "pve-god" o "god-pvp".
export function readTags(text) {
  const tags = [...text.matchAll(/\(([^()]*\bpv[ep]\b[^()]*)\)|tags:\s*(.*)$/gi)].map(m => m[1] || m[2]).join(' ') || text;
  if (/\(not great/i.test(text)) return null;
  const one = (m) => new RegExp(`${m}-god|god-${m}`, 'i').test(tags) ? 2 : new RegExp(`\\b${m}`, 'i').test(tags) ? 1 : 0;
  const pve = one('pve'), pvp = one('pvp');
  return pve || pvp ? { pve, pvp } : { pve: 1, pvp: 1 }; // non lo dice: vale per entrambe
}

// Lettore riga per riga. Le righe sono permutazioni (ogni canna con ogni caricatore): si riuniscono per arma, tratti e nota.
export function rollReader(store) {
  const cats = new Map(), weapons = {};
  const catOf = (h) => {
    if (!cats.has(h)) cats.set(h, store.getDef(ITEM, h >>> 0)?.plug?.plugCategoryIdentifier || '');
    return cats.get(h);
  };
  let head = '', note = '', tags = null, block = 0;
  const line = (l) => {
    if (l.startsWith('dimwishlist:')) {
      const m = l.match(/^dimwishlist:item=(\d+)&perks=([\d,]+)(?:#notes:(.*))?/);
      if (!m) return; // i consigli negativi (item=-…) non servono
      if (m[3] !== undefined && m[3] !== note) { note = m[3]; tags = null; block++; }
      tags ??= { v: readTags(`${head} ${note}`) };
      if (!tags.v) return;
      const t = [], x = {};
      for (const h of m[2].split(',')) {
        const c = catOf(h);
        if (c === 'frames') t.push(h); else if (c && c !== 'origins' && c !== 'catalysts') (x[c] ??= []).push(h);
      }
      if (!t.length) return;
      const list = weapons[m[1]] ??= new Map(), k = `${t.sort().join()}|${block}`;
      const e = list.get(k) || { t, x: {}, ...tags.v };
      for (const [c, hs] of Object.entries(x)) { const s = e.x[c] ??= new Set(); hs.forEach(h => s.add(h)); }
      list.set(k, e);
    } else if (l.startsWith('//notes:')) { note = l.slice(8); tags = null; block++; }
    else if (l.startsWith('//')) { head = `${head} ${l.slice(2)}`.slice(-600); tags = null; }
    else if (!l.trim()) { head = note = ''; tags = null; block++; }
  };
  // Stessi tratti consigliati da più note: una voce sola, con quante sono.
  const end = () => Object.fromEntries(Object.entries(weapons).map(([w, list]) => {
    const by = new Map();
    for (const e of list.values()) {
      const k = `${e.t.join()}|${e.pve}${e.pvp}`, o = by.get(k) || { t: e.t, x: {}, pve: e.pve, pvp: e.pvp, n: 0 };
      o.n++;
      for (const [c, s] of Object.entries(e.x)) o.x[c] = new Set([...(o.x[c] || []), ...s]);
      by.set(k, o);
    }
    return [w, [...by.values()].map(o => ({ ...o, x: Object.values(o.x).map(s => [...s]) }))];
  }));
  return { line, end };
}

export async function updateRolls(store, manifest, log = console.log) {
  try {
    const same = data?.manifest === manifest;
    const res = await fetch(URL_LIST, { headers: same && data.etag ? { 'If-None-Match': data.etag } : {} });
    if (res.status === 304) return false;
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const r = rollReader(store), dec = new TextDecoder();
    let buf = '';
    for await (const part of res.body) {
      buf += dec.decode(part, { stream: true });
      const lines = buf.split(/\r?\n/);
      buf = lines.pop();
      lines.forEach(r.line);
      await new Promise(ok => setImmediate(ok)); // il sito risponde anche mentre legge
    }
    r.line(buf);
    const weapons = r.end(), n = Object.keys(weapons).length;
    if (n < 100) throw new Error('elenco vuoto o in un formato nuovo');
    data = { format: FORMAT, etag: res.headers.get('etag'), manifest, fetchedAt: new Date().toISOString(), weapons };
    memo = new WeakMap();
    fs.writeFileSync(FILE, JSON.stringify(data));
    log(`Roll consigliati: aggiornati (${n} armi)`);
    return true;
  } catch (e) {
    log(`Roll consigliati: aggiornamento non riuscito (${e.message})`);
    return false;
  }
}
export const rollsDate = () => data?.fetchedAt || null;

// Le versioni migliorate dei perk hanno lo stesso nome, a volte con "potenziato" in fondo.
const plain = (name) => name.replace(/ (potenziat|migliorat)[oaie]$/i, '');
// Nomi e insiemi di plug si ripetono da un'arma all'altra: si leggono una volta sola.
const read = new WeakMap();
const cached = (store) => { if (!read.has(store)) read.set(store, { names: new Map(), sets: new Map() }); return read.get(store); };
function nameOf(store, h) {
  const { names } = cached(store), k = h >>> 0;
  if (!names.has(k)) names.set(k, plain(store.entry(ITEM, k)?.name || ''));
  return names.get(k);
}
function setNames(store, h) {
  const { sets } = cached(store);
  if (!sets.has(h)) sets.set(h, (store.getDef('DestinyPlugSetDefinition', h)?.reusablePlugItems || []).map(p => nameOf(store, p.plugItemHash)));
  return sets.get(h);
}

// Consigli per un'arma, con i nomi dei perk. Senza un elenco suo si usano quelli delle ristampe con lo stesso nome,
// tenendo solo i tratti che questa versione può davvero avere. null: arma senza tiri casuali o che nessuno consiglia.
export function combosFor(store, hash) {
  if (!data) return null;
  let cache = memo.get(store);
  if (!cache) {
    const byName = new Map();
    for (const h of Object.keys(data.weapons)) {
      const n = store.entry(ITEM, h >>> 0)?.name;
      if (n) byName.set(n, [...(byName.get(n) || []), h]);
    }
    memo.set(store, cache = { byName, ready: new Map() });
  }
  const id = String(hash >>> 0);
  if (cache.ready.has(id)) return cache.ready.get(id);
  const d = store.getDef(ITEM, hash >>> 0), can = new Set();
  let random = false;
  if (d?.itemType === 3) for (const s of d.sockets?.socketEntries || []) {
    if (s.randomizedPlugSetHash) random = true;
    // Solo le colonne dei tiri casuali: le altre (mod, shader, decori) non c'entrano.
    if (s.randomizedPlugSetHash) for (const n of setNames(store, s.randomizedPlugSetHash)) can.add(n);
    else for (const p of s.reusablePlugItems || []) can.add(nameOf(store, p.plugItemHash));
  }
  let out = null;
  if (random) {
    const from = data.weapons[id] ? [id] : cache.byName.get(d.displayProperties?.name) || [];
    const by = new Map();
    for (const c of from.flatMap(h => data.weapons[h])) {
      const t = [...new Set(c.t.map(h => nameOf(store, h)))];
      if (!t.every(n => n && can.has(n))) continue;
      const x = c.x.map(l => [...new Set(l.map(h => nameOf(store, h)))].filter(n => can.has(n))).filter(l => l.length);
      const k = `${[...t].sort().join('|')}#${c.pve}${c.pvp}`, o = by.get(k);
      if (o) o.n += c.n; else by.set(k, { t, x, pve: c.pve, pvp: c.pvp, n: c.n, plugs: c.t });
    }
    const list = [...by.values()];
    // Se per una modalità nessuno ha segnato un migliore, lo sono i tratti consigliati da più fonti.
    for (const m of ['pve', 'pvp']) if (!list.some(c => c[m] === 2)) {
      const max = Math.max(0, ...list.filter(c => c[m]).map(c => c.n));
      if (list.filter(c => c[m] && c.n === max).length <= 2) for (const c of list) if (c[m] && c.n === max) c[m] = 2;
    }
    if (list.length) out = list.sort((a, b) => Math.max(b.pve, b.pvp) - Math.max(a.pve, a.pvp) || b.n - a.n);
  }
  cache.ready.set(id, out);
  return out;
}
// cols: per ogni colonna, gli hash dei perk della copia (il primo è quello attivo).
export const gradeOf = (store, hash, cols) => gradeRoll(combosFor(store, hash), cols.map(c => c.map(h => nameOf(store, h))));

// Per la pagina dell'arma: i consigli con le icone.
export function rollsFor(store, hash) {
  const list = combosFor(store, hash);
  return list && { fetchedAt: rollsDate(), combos: list.map(({ plugs, ...c }) => ({ ...c, icons: c.t.map(n => store.entry(ITEM, plugs.find(h => nameOf(store, h) === n) >>> 0)?.icon) })) };
}

// Prepara i consigli di tutte le armi un po' alla volta, così il primo che apre il suo deposito non aspetta.
export async function warmRolls(store) {
  const list = store.world.prepare("SELECT id FROM DestinyInventoryItemDefinition WHERE json LIKE '%\"itemType\":3,%'").all();
  for (const [i, r] of list.entries()) {
    combosFor(store, r.id);
    if (i % 10 === 9) await new Promise(ok => setTimeout(ok, 5));
  }
}
