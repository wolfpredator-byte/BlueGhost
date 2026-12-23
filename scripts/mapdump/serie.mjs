// Collezionabili che nelle mappe del gioco non portano il proprio hash: ogni oggetto ha una condizione con un numero interno, e quei numeri
// vanno di pari passo con quelli della lista. Aggiunge le posizioni a collezionabili.txt. Istruzioni nel README.
// Uso: node scripts/mapdump/serie.mjs <luoghi.bin> <oggetti.txt, da "mapdump.exe oggetti"> <collezionabili.txt>     (--tipi stampa i tipi da cercare)
import fs from 'node:fs';
import { Store } from '../../server/db.js';
import { readPointer } from '../../server/manifest.js';

const LISTS = [
  { list: 2526495740, kind: '0b458ed0', name: 'Urne di Kepler' },
  { list: 2609997025, kind: 'fb420594', name: 'Uova corrotte' },
  { list: 817948795, kind: '0572abb1', name: 'Pinguini souvenir' },
  { list: 1856270404, kind: 'dffb9216', name: 'Spettri morti – Luna' },
  // L'hash della lista è quello dell'espositore: gli oggetti da raccogliere sono la serie subito prima, nello stesso ordine.
  { list: 1793940260, kind: '014e9a84', name: 'Statuette di Nimbus', shift: 9 },
];
if (process.argv[2] === '--tipi') { console.log(LISTS.map(l => l.kind).join(',')); process.exit(); }
const [, , base, objects, out] = process.argv;
const ind = fs.readFileSync(`${base}.indici`), cond = fs.readFileSync(`${base}.condizioni`);
const index = new Map(), rows = new Map(); // hash → numero nella lista; hash → riga delle condizioni
for (let i = 0, n = ind.readUInt32LE(8); i < n; i++) index.set(ind.readUInt32LE(0x40 + i * 12), ind.readUInt32LE(0x48 + i * 12));
for (let i = 0, n = cond.readUInt32LE(8); i < n; i++) rows.set(cond.readUInt32LE(0x40 + i * 32), 0x40 + i * 32);
const first = (h) => { const q = rows.get(h); if (q === undefined) return null; const r = q + 24 + cond.readInt32LE(q + 24); return cond.readUInt32LE(r) ? cond.readUInt32LE(r + 8) : null; };

const store = new Store(readPointer()), lines = fs.readFileSync(objects, 'utf8').split('\n').filter(Boolean).map(l => l.trim().split(' ')), add = [];
for (const { list, kind, name, shift } of LISTS) {
  const byIndex = new Map(store.getDef('DestinyChecklistDefinition', list).entries.map(e => [index.get(e.hash >>> 0), e.hash >>> 0])), start = Math.min(...byIndex.keys());
  const mine = new Map(); // numero → posizione; dove l'oggetto può comparire in più punti vale il primo
  for (const [k, x, y, z, ...data] of lines) {
    if (k !== kind) continue;
    const vals = data.map(v => parseInt(v, 16));
    const n = shift ? vals.map(v => index.get(v)).find(v => v >= start - shift && v < start) : vals.map(first).find(v => v !== null);
    if (n !== undefined && !mine.has(n)) mine.set(n, [x, y, z]);
  }
  const off = shift ? -shift : Math.min(...mine.keys()) - start, wrong = [...mine.keys()].filter(n => !byIndex.has(n - off));
  if (!mine.size || wrong.length) throw new Error(`${name}: i numeri non combaciano (${wrong.length} su ${mine.size}). Il gioco è cambiato: i tipi in LISTS vanno ricontrollati.`);
  for (const [n, p] of mine) add.push([byIndex.get(n - off), ...p, 'serie'].join(' '));
  console.log(name.padEnd(24), `${mine.size} su ${byIndex.size}`);
}
const done = new Set(add.map(l => l.split(' ')[0])), old = fs.readFileSync(out, 'utf8').split(/\r?\n/).filter(l => l && !done.has(l.split(' ')[0]));
fs.writeFileSync(out, [...old, ...add].join('\n') + '\n');
