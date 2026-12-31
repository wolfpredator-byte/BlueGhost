// Descrizioni della community di Clarity (https://d2clarity.com): effetti reali e numeri di perk, esotiche e abilità.
// Sono in inglese e si mostrano così come sono, con la fonte ben visibile (condizioni d'uso: d2clarity.com/partnerships).
// Copia locale in data/clarity.json, aggiornata quando cambia versions.json.
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';

const BASE = 'https://database-clarity.github.io/Live-Clarity-Database';
const FILE = path.join(config.dataDir, 'clarity.json');

let data = new Map();
let version = null;

function load() {
  try {
    const saved = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    data = new Map(Object.entries(saved.data));
    version = saved.version;
  } catch { /* nessuna copia locale ancora */ }
}

// Tiene solo ciò che serve: nome e righe in inglese ({ text, classNames, link }).
function slim(raw) {
  const out = {};
  for (const [hash, e] of Object.entries(raw)) {
    const blocks = e.descriptions?.en;
    if (!blocks?.length) continue;
    out[hash] = {
      name: e.name || '',
      blocks: blocks.map(b => (b.linesContent || []).map(l => ({
        text: l.text || '', ...(l.classNames?.length ? { cls: l.classNames } : {}), ...(l.link ? { link: l.link } : {}),
      }))),
    };
  }
  return out;
}

export async function updateClarity(log = console.log) {
  if (!data.size) load();
  try {
    const v = (await (await fetch(`${BASE}/versions.json`)).json()).descriptions;
    if (v === version && data.size) return false;
    const res = await fetch(`${BASE}/descriptions/dim.json`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const fresh = slim(await res.json());
    fs.mkdirSync(config.dataDir, { recursive: true });
    fs.writeFileSync(FILE, JSON.stringify({ version: v, fetchedAt: new Date().toISOString(), data: fresh }));
    data = new Map(Object.entries(fresh));
    version = v;
    log(`Clarity: descrizioni della community aggiornate (versione ${v}, ${data.size} voci)`);
    return true;
  } catch (e) {
    log(`Clarity: aggiornamento non riuscito (${e.message})`);
    return false;
  }
}

export const clarityFor = (hash) => data.get(String(hash)) || null;
/** Le voci il cui testo contiene una di queste espressioni. */
export const clarityIdsWith = (re) => [...data].filter(([, e]) => e.blocks.some(b => re.test(b.map(l => l.text).join('')))).map(([id]) => id);
export const clarityVersion = () => version;

// Aggiunge le descrizioni della community all'oggetto e ai suoi plug (anche alla versione migliorata).
export function attachClarity(item) {
  if (!item || !data.size) return item;
  const own = clarityFor(item.hash);
  if (own) item.clarity = own.blocks;
  for (const cat of item.sockets || []) for (const s of cat.sockets) for (const p of s.plugs) {
    const c = clarityFor(p.hash);
    if (c) p.clarity = c.blocks;
    if (p.enhanced) {
      const ce = clarityFor(p.enhanced.hash);
      if (ce) p.enhanced.clarity = ce.blocks;
    }
  }
  return item;
}

load();
