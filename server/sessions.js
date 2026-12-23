// Archivio delle sessioni: in memoria e, cifrato, in sessions.enc (data/, o il volume su Railway), così l'accesso sopravvive ai riavvii.
// Sul disco non c'è mai niente di leggibile: i token sono cifrati (AES-256-GCM) e del cookie si tiene solo l'impronta.
import fs from 'node:fs';
import crypto from 'node:crypto';
import { config } from './config.js';
import { vault, hasSecret, sha256 as idOf } from './vault.js';

const box = vault('sessions.enc', 'sessions-v1', 'Sessioni');
// La cache del profilo e dei venditori resta in memoria: si riscarica da Bungie.
const KEEP = ['access', 'accessExp', 'refresh', 'refreshExp', 'user', 'memberships', 'membership', 'until', 'undo'];

const expired = (s, now = Date.now()) => now > s.until || (now > s.accessExp && (!s.refresh || now > s.refreshExp));

const load = () => new Map(box.read().filter(([, s]) => !expired(s)).map(([id, s]) => [id, { ...s, cache: null }]));

// Si leggono solo quando servono: server/mcp.js importa questo codice ma non deve né aprire né riscrivere il file del sito.
let loaded = null;
const all = () => loaded ??= load();

// Da chiamare dopo ogni cambiamento da ricordare (accesso, uscita, token rinnovati).
export function saveSessions() {
  box.write([...all()].map(([id, s]) => [id, Object.fromEntries(KEEP.map(k => [k, s[k]]))]));
}
// Allunga una sessione ancora in uso (da Claude, che non ha il cookie).
export function extendSession(session, days) {
  session.until = Math.max(session.until, Date.now() + days * 86400e3);
  saveSessions();
}
// Bungie non accetta più i suoi token: la sessione non serve più.
export function endSession(session) {
  session.until = 0;
  saveSessions();
}

export function getSession(sid) {
  const s = sid ? all().get(idOf(sid)) : null;
  return s && Date.now() <= s.until ? s : null;
}
export function addSession(session, days) {
  const sid = crypto.randomBytes(32).toString('hex');
  session.until = Date.now() + days * 86400e3;
  all().set(idOf(sid), session);
  saveSessions();
  return sid;
}
export function removeSession(sid) {
  if (sid && all().delete(idOf(sid))) saveSessions();
}
export const allSessions = () => [...all().values()].filter(s => !expired(s));

// Dove finiscono le sessioni, provando davvero a scrivere: si vede in /api/status e nel log all'avvio.
// 'volume' e 'disco' resistono ai riavvii; gli altri valori dicono perché l'accesso si perde.
export function checkStorage() {
  let state = process.env.RAILWAY_VOLUME_MOUNT_PATH ? 'volume' : process.env.RAILWAY_ENVIRONMENT_ID ? 'manca il volume' : 'disco';
  if (!hasSecret) state = 'manca il segreto';
  else {
    const probe = `${box.file}.prova`;
    try {
      fs.mkdirSync(config.persistDir, { recursive: true });
      fs.writeFileSync(probe, 'ok');
      fs.rmSync(probe);
    } catch (e) {
      state = 'non scrivibile';
      console.error('Cartella delle sessioni non scrivibile:', e.message);
    }
  }
  console.log(`Sessioni: ${state}, ${all().size} recuperate`);
  return state;
}

// Sessioni scadute: via ogni ora. Lo avvia solo il sito.
export function cleanSessions() {
  const before = all().size;
  for (const [id, s] of all()) if (expired(s)) all().delete(id);
  if (all().size !== before) saveSessions();
}
