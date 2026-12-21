// Destiny Data Compendium (foglio Google della community, in inglese): numeri reali di perk, esotiche, mod,
// bonus dei set, abilità di classe e sottoclassi.
// NON ha una licenza: finché l'autore (Discord: destinydatacompendium) non dà il permesso si usa solo in locale,
// con COMPENDIUM=1 nel file .env. Il foglio usa i nomi inglesi: si collegano agli oggetti con i nomi inglesi del manifest.
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';
import { getRemoteManifest } from './manifest.js';

const SHEET = '1WaxvbLx7UoSZaBqdFr1u32F2uWVLo-CJunJB4nlGUE4';
export const COMPENDIUM_URL = `https://docs.google.com/spreadsheets/d/${SHEET}`;
// Fogli con voci "nome → descrizione". Landing, Game Mechanics e i fogli OLD non descrivono oggetti precisi.
const TABS = ['Weapon Perks', 'Exotic Weapons', 'Exotic Armors', 'Exotic Class', 'Armor Perks', 'Armor Mods',
  'Artifact Perks', 'Class Abilities', 'Arc', 'Solar', 'Void', 'Stasis', 'Strand', 'Prismatic'];
const FILE = path.join(config.dataDir, 'compendium.json');
const NAMES_FILE = path.join(config.dataDir, 'names_en.json');
const MAX_AGE = 24 * 3600e3;

let byHash = new Map(), bySet = new Map(), meta = null;

const norm = (s) => String(s || '').toLowerCase().replace(/[’‘`]/g, "'").replace(/[↑*]/g, '').replace(/\s+/g, ' ').trim();

function load() {
  try {
    const saved = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    byHash = new Map(Object.entries(saved.items));
    bySet = new Map(Object.entries(saved.sets));
    meta = { fetchedAt: saved.fetchedAt, matched: saved.matched, unmatched: saved.unmatched };
  } catch { /* nessuna copia locale */ }
}

// Nomi inglesi di armi, armature, plug (perk, mod, abilità) e set, per collegare le righe del foglio agli hash.
async function englishNames(log) {
  const remote = await getRemoteManifest();
  try {
    const saved = JSON.parse(fs.readFileSync(NAMES_FILE, 'utf8'));
    if (saved.version === remote.version) return saved;
  } catch { /* da scaricare */ }
  log('Compendium: scarico i nomi inglesi del manifest…');
  const paths = remote.jsonWorldComponentContentPaths.en;
  const get = async (t) => (await fetch(config.bungieBase + paths[t])).json();
  const items = {}, sets = {};
  for (const [hash, d] of Object.entries(await get('DestinyInventoryItemLiteDefinition'))) {
    const n = norm(d.displayProperties?.name);
    if (!n || d.redacted || ![2, 3, 16, 19].includes(d.itemType)) continue;
    (items[n] ||= []).push(hash);
  }
  for (const [hash, d] of Object.entries(await get('DestinyEquipableItemSetDefinition'))) {
    const n = norm(d.displayProperties?.name);
    if (n) sets[n] = hash;
  }
  const out = { version: remote.version, items, sets };
  fs.writeFileSync(NAMES_FILE, JSON.stringify(out));
  return out;
}

function parseCsv(t) {
  const rows = [];
  let row = [], f = '', q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) {
      if (c === '"' && t[i + 1] === '"') { f += '"'; i++; } else if (c === '"') q = false; else f += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n') { row.push(f); rows.push(row); row = []; f = ''; }
    else f += c;
  }
  row.push(f); rows.push(row);
  return rows;
}

// Coppie "nome → testo" da un foglio. Il nome è la prima riga di una cella breve; il testo è la cella piena
// successiva sulla stessa riga. Una riga con solo testo continua la voce sopra nella stessa colonna
// (es. "4 Piece | …" sotto "2 Piece | …" nei bonus dei set).
// Il foglio dell'artefatto ha invece una riga di nomi e sotto una riga di testi, spostati di una colonna a sinistra.
function extract(rows, nameRows = false) {
  const entries = [], lastByCol = new Map();
  let names = new Map();
  for (const row of rows) {
    const before = entries.length, shorts = new Map();
    for (let i = 0; i < row.length; i++) {
      const cell = row[i].trim();
      if (!cell) continue;
      if (cell.length < 60 && !cell.includes('\n')) shorts.set(i, cell);
      const above = nameRows && (names.get(i + 1) || names.get(i));
      if (above && cell.length >= 25) {
        const e = { name: above, text: cell };
        entries.push(e);
        lastByCol.set(i, e);
        continue;
      }
      const name = cell.split('\n')[0].trim();
      let j = i + 1;
      while (j < row.length && j <= i + 3 && !row[j].trim()) j++;
      const text = (row[j] || '').trim();
      if (name.length >= 2 && name.length <= 60 && text.length >= 25 && j <= i + 3) {
        const extra = (row[j + 1] || '').trim();
        const e = { name, text: extra && /cooldown|scalar/i.test(extra) ? `${text}\n\n${extra}` : text };
        entries.push(e);
        lastByCol.set(j, e);
        i = j + (e.text !== text ? 1 : 0);
      } else if (cell.length >= 25 && lastByCol.has(i) && (cell.includes('\n') || /^\d+ piece/i.test(cell))) {
        lastByCol.get(i).text += `\n\n${cell}`;
      }
    }
    names = entries.length === before ? shorts : new Map();
  }
  return entries;
}

export async function updateCompendium(log = console.log) {
  if (!config.compendium) return false;
  if (!byHash.size) load();
  if (meta && Date.now() - new Date(meta.fetchedAt).getTime() < MAX_AGE) return false;
  try {
    const names = await englishNames(log);
    const items = {}, sets = {};
    let matched = 0, unmatched = 0;
    for (const tab of TABS) {
      const res = await fetch(`${COMPENDIUM_URL}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(tab)}`);
      if (!res.ok) throw new Error(`${tab}: HTTP ${res.status}`);
      for (const e of extract(parseCsv(await res.text()), tab === 'Artifact Perks')) {
        const n = norm(e.name);
        const entry = { tab, name: e.name, text: e.text };
        if (tab === 'Armor Perks' && names.sets[n]) { (sets[names.sets[n]] ||= []).push(entry); matched++; continue; }
        const hashes = names.items[n];
        if (!hashes) { unmatched++; continue; }
        matched++;
        for (const h of hashes) if (!(items[h] ||= []).some(x => x.tab === tab && x.name === e.name)) items[h].push(entry);
      }
    }
    const fetchedAt = new Date().toISOString();
    fs.writeFileSync(FILE, JSON.stringify({ fetchedAt, matched, unmatched, items, sets }));
    byHash = new Map(Object.entries(items));
    bySet = new Map(Object.entries(sets));
    meta = { fetchedAt, matched, unmatched };
    log(`Compendium: ${matched} voci collegate, ${unmatched} senza corrispondenza (solo uso locale)`);
    return true;
  } catch (e) {
    log(`Compendium: aggiornamento non riuscito (${e.message})`);
    return false;
  }
}

export const compendiumInfo = () => (config.compendium ? meta : null);

// Aggiunge le voci del Compendium all'oggetto, ai suoi plug e al suo set.
export function attachCompendium(item) {
  if (!item || !config.compendium || !byHash.size) return item;
  const own = byHash.get(String(item.hash));
  if (own) item.compendium = own;
  for (const cat of item.sockets || []) for (const s of cat.sockets) for (const p of s.plugs) {
    const c = byHash.get(String(p.hash));
    if (c) p.compendium = c;
  }
  if (item.set?.hash && bySet.has(item.set.hash)) item.set.compendium = bySet.get(item.set.hash);
  return item;
}

if (config.compendium) load();
