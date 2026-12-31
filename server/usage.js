// Quali armi si usano davvero in incursioni e segrete: un campione dei resoconti pubblici di Bungie, rinnovato ogni settimana.
// Si tengono solo i conteggi per arma: mai giocatori, nomi o partite. È un consiglio ("forte da sola"), non decide la build.
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';

const FILE = path.join(config.dataDir, 'usage.json'), SEED = new URL('./usage-seed.json', import.meta.url);
const EVERY = 7 * 86400e3, RETRY = 6 * 3600e3, READS = 3000, PARALLEL = 4, SPAN = 400000, MIN_KILLS = 3;
const HARD = [4, 82]; // incursioni e segrete
let saved = null, running = null, nextTry = 0; // saved: { at, last: ultimo resoconto noto, n: presenze contate, guns: { nome: presenze } }
const load = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const read = () => saved ||= [load(FILE), load(SEED)].filter(Boolean).sort((a, b) => b.at - a.at)[0] || { at: 0, last: 17328556059, n: 0, guns: {} };

/** Un resoconto, o null se non c'è; se Bungie non risponde lancia. */
async function report(id) {
  const res = await fetch(`https://stats.bungie.net/Platform/Destiny2/Stats/PostGameCarnageReport/${id}/`, { headers: { 'X-API-Key': config.apiKey }, signal: AbortSignal.timeout(12e3) });
  const body = await res.json();
  if (body.Response) return body.Response;
  if (body.ErrorCode === 1653) return null; // resoconto inesistente
  throw new Error(body.Message || `Bungie HTTP ${res.status}`);
}

/** L'ultimo resoconto pubblicato: gli id crescono, quindi si va avanti a passi doppi e poi si dimezza. */
async function newest(from) {
  let ok = from, step = 1e6;
  while (step < 1e10 && await report(ok + step)) { ok += step; step *= 2; }
  for (let bad = ok + step; bad - ok > 2000;) { const mid = Math.floor((ok + bad) / 2); if (await report(mid)) ok = mid; else bad = mid; }
  return ok;
}

/** Aggiunge un resoconto ai conteggi: un'arma conta una volta per giocatore, con almeno tre uccisioni. */
export function count(rep, nameOf, out) {
  if (!rep.activityDetails.modes.some(m => HARD.includes(m))) return;
  for (const e of rep.entries) {
    const names = new Set((e.extended?.weapons || []).filter(w => w.values.uniqueWeaponKills?.basic?.value >= MIN_KILLS).map(w => nameOf(w.referenceId)).filter(Boolean));
    if (!names.size) continue;
    out.n++; for (const n of names) out.guns[n] = (out.guns[n] || 0) + 1;
  }
}

export async function sample(store, { reads = READS, parallel = PARALLEL } = {}) {
  const old = read(), last = await newest(old.last), got = { n: 0, guns: {} }, memo = new Map(); let left = reads, fails = 0;
  const nameOf = (h) => { if (!memo.has(h)) memo.set(h, store.getDef('DestinyInventoryItemDefinition', h)?.displayProperties?.name || ''); return memo.get(h); };
  await Promise.all(Array.from({ length: parallel }, async () => { while (left-- > 0 && fails < 30) try { const r = await report(last - Math.floor(Math.random() * SPAN)); if (r) count(r, nameOf, got); } catch { fails++; } }));
  if (fails >= 30 || got.n < 50) throw new Error('Campione troppo piccolo');
  // I conteggi vecchi pesano la metà: le abitudini cambiano, ma non in una settimana sola.
  const guns = {}; for (const n of new Set([...Object.keys(old.guns), ...Object.keys(got.guns)])) { const v = (old.guns[n] || 0) / 2 + (got.guns[n] || 0); if (v >= 1) guns[n] = v; }
  return { at: Date.now(), last, n: old.n / 2 + got.n, guns };
}

/** { n, at, guns: { nome: su 100 giocatori quanti la usano } }: solo quelle sopra l'uno per cento. Risponde subito; il rinnovo gira dietro. */
export function usage(store, now = Date.now()) {
  const u = read();
  if (config.apiKey && now - u.at > EVERY && now > nextTry && !running) {
    nextTry = now + RETRY;
    running = sample(store).then(x => { saved = x; try { fs.writeFileSync(FILE, JSON.stringify(x)); } catch { /* resta in memoria */ } }).catch(() => {}).finally(() => { running = null; });
  }
  return { n: Math.round(u.n), at: u.at, guns: Object.fromEntries(Object.entries(u.guns).map(([k, v]) => [k, Math.round(1000 * v / u.n) / 10]).filter(([, p]) => p >= 1).sort((a, b) => b[1] - a[1])) };
}
