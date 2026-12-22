// Nomi inglesi ufficiali (manifest di Bungie): il sito resta in italiano, ma guide e build online sono quasi sempre in inglese.
// Servono alla ricerca, agli strumenti per Claude e al Compendium. Si riscaricano con ogni nuova versione del manifest.
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';
import { getRemoteManifest } from './manifest.js';

const ITEM = 'DestinyInventoryItemDefinition';
// Tabella del sito → tabella inglese da scaricare. Degli oggetti basta la versione leggera.
const SOURCES = {
  [ITEM]: 'DestinyInventoryItemLiteDefinition', DestinyActivityDefinition: 0, DestinyRecordDefinition: 0, DestinyPresentationNodeDefinition: 0,
  DestinyDestinationDefinition: 0, DestinyActivityModifierDefinition: 0, DestinyEquipableItemSetDefinition: 0,
};
const FILE = path.join(config.dataDir, 'english.json');
const MAX_PARTIAL = 3000;

// Per i confronti: senza maiuscole, accenti, apostrofi e punteggiatura.
export const plain = (s) => String(s || '').normalize('NFD').replace(/[\p{M}'’‘`]/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

let version = null, names = new Map(), exact = new Map(); // "tabella/id" → nome; nome semplificato → chiavi
let running = null;

function use(saved) {
  const byKey = new Map(), byName = new Map();
  for (const [tbl, list] of Object.entries(saved.tables)) for (const [id, name] of list) {
    const key = `${tbl}/${id}`, n = plain(name);
    if (!n) continue;
    byKey.set(key, name);
    if (byName.has(n)) byName.get(n).push(key); else byName.set(n, [key]);
  }
  ({ version } = saved);
  names = byKey;
  exact = byName;
}

// Il file degli oggetti pesa 60 MB: si legge a pezzi, una definizione alla volta, per non riempire la memoria del server.
async function* definitions(stream) {
  // La chiave ({"hash": {…}) è l'unico posto dove la versione leggera scrive l'hash.
  let rest = Buffer.alloc(0), depth = 0, quoted = false, escaped = false, from = -1, key = '';
  for await (const chunk of stream) {
    const b = rest.length ? Buffer.concat([rest, chunk]) : Buffer.from(chunk);
    for (let i = rest.length; i < b.length; i++) {
      const c = b[i];
      if (quoted) {
        if (escaped) escaped = false; else if (c === 92) escaped = true; else if (c === 34) quoted = false; else if (depth === 1) key += String.fromCharCode(c);
      } else if (c === 34) { quoted = true; if (depth === 1) key = ''; }
      else if (c === 123 && ++depth === 2) from = i;
      else if (c === 125 && --depth === 1) { yield [key, JSON.parse(b.toString('utf8', from, i + 1))]; from = -1; }
    }
    // Resta da parte solo la definizione cominciata e non finita.
    rest = from < 0 ? Buffer.alloc(0) : b.subarray(from);
    if (from > 0) from = 0;
  }
  if (depth) throw new Error('file incompleto');
}

async function download(remote) {
  const tables = {};
  for (const [tbl, source] of Object.entries(SOURCES)) {
    const res = await fetch(config.bungieBase + remote.jsonWorldComponentContentPaths.en[source || tbl]);
    if (!res.ok) throw new Error(`${tbl}: HTTP ${res.status}`);
    const list = tables[tbl] = [];
    for await (const [id, d] of definitions(res.body)) {
      const name = d.titleInfo?.titlesByGender?.Male || d.displayProperties?.name;
      if (name && !d.redacted) list.push(tbl === ITEM ? [id, name, d.itemType] : [id, name]);
    }
  }
  if (tables[ITEM].length < 1000) throw new Error('formato inatteso');
  return { version: remote.version, tables };
}

export function updateEnglish(log = console.log) {
  running ||= (async () => {
    try {
      const remote = await getRemoteManifest();
      if (version === remote.version) return true;
      let saved = null;
      try { saved = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch { /* da scaricare */ }
      if (saved?.version !== remote.version) {
        saved = await download(remote);
        fs.mkdirSync(config.dataDir, { recursive: true });
        fs.writeFileSync(`${FILE}.tmp`, JSON.stringify(saved));
        fs.renameSync(`${FILE}.tmp`, FILE);
      }
      use(saved);
      log(`Nomi inglesi: ${names.size}`);
      return true;
    } catch (e) {
      log(`Nomi inglesi non aggiornati (${e.message})`);
      return false;
    } finally { running = null; }
  })();
  return running;
}

// ---------- uso ----------

export const englishName = (tbl, id) => names.get(`${tbl}/${id}`) || null;
export const englishExact = (q) => exact.get(plain(q)) || [];
export const englishItems = (q) => englishExact(q).filter(k => k.startsWith(`${ITEM}/`)).map(k => k.slice(ITEM.length + 1));
export const englishCount = () => names.size;
// Nomi che contengono tutte le parole; first sono quelli che cominciano proprio così.
export function englishPartial(q) {
  const n = plain(q), words = n.split(' ').filter(Boolean), keys = [], first = [];
  if (n.length < 3) return { keys, first };
  for (const [name, list] of exact) {
    if (!words.every(w => name.includes(w))) continue;
    keys.push(...list);
    if (name.startsWith(n)) first.push(...list);
    if (keys.length > MAX_PARTIAL) break;
  }
  return { keys, first };
}
// Per il Compendium: le sue righe si collegano per nome ad armi, armature, plug e set.
export function englishForSheet(norm) {
  const items = {}, sets = {};
  let saved;
  try { saved = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch { return null; }
  for (const [id, name, type] of saved.tables[ITEM]) if ([2, 3, 16, 19].includes(type)) (items[norm(name)] ||= []).push(id);
  for (const [id, name] of saved.tables.DestinyEquipableItemSetDefinition) sets[norm(name)] = id;
  return { items, sets };
}

try { use(JSON.parse(fs.readFileSync(FILE, 'utf8'))); } catch { /* prima volta */ }
