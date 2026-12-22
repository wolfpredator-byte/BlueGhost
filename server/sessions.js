// Archivio delle sessioni: in memoria e, cifrato, in sessions.enc (data/, o il volume su Railway), così l'accesso sopravvive ai riavvii.
// Sul disco non c'è mai niente di leggibile: i token sono cifrati (AES-256-GCM) e del cookie si tiene solo l'impronta.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { config } from './config.js';

const FILE = path.join(config.persistDir, 'sessions.enc');
// La cache del profilo e dei venditori resta in memoria: si riscarica da Bungie.
const KEEP = ['access', 'accessExp', 'refresh', 'refreshExp', 'user', 'memberships', 'membership', 'until'];

// Senza un segreto non si salva niente: tenere la chiave accanto al file non proteggerebbe i token.
const secret = config.sessionSecret || config.clientSecret;
const key = secret ? Buffer.from(crypto.hkdfSync('sha256', secret, 'blueghost', 'sessions-v1', 32)) : null;

const idOf = (sid) => crypto.createHash('sha256').update(sid).digest('hex');
const expired = (s, now = Date.now()) => now > s.until || (now > s.accessExp && (!s.refresh || now > s.refreshExp));

function load() {
  if (!key || !fs.existsSync(FILE)) return new Map();
  try {
    const b = fs.readFileSync(FILE);
    const d = crypto.createDecipheriv('aes-256-gcm', key, b.subarray(0, 12), { authTagLength: 16 });
    d.setAuthTag(b.subarray(12, 28));
    const list = JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8'));
    return new Map(list.filter(([, s]) => !expired(s)).map(([id, s]) => [id, { ...s, cache: null }]));
  } catch (e) {
    // File rovinato o segreto cambiato: si riparte da zero, bisogna solo accedere di nuovo.
    console.error('Sessioni salvate non leggibili, si riparte da zero:', e.message);
    return new Map();
  }
}

// Si leggono solo quando servono: server/mcp.js importa questo codice ma non deve né aprire né riscrivere il file del sito.
let loaded = null;
const all = () => loaded ??= load();

// Da chiamare dopo ogni cambiamento da ricordare (accesso, uscita, token rinnovati).
export function saveSessions() {
  if (!key) return;
  try {
    const list = [...all()].map(([id, s]) => [id, Object.fromEntries(KEEP.map(k => [k, s[k]]))]);
    const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', key, iv);
    const body = Buffer.concat([c.update(JSON.stringify(list), 'utf8'), c.final()]);
    fs.mkdirSync(config.persistDir, { recursive: true });
    fs.writeFileSync(`${FILE}.tmp`, Buffer.concat([iv, c.getAuthTag(), body]), { mode: 0o600 });
    fs.renameSync(`${FILE}.tmp`, FILE);
  } catch (e) {
    console.error('Sessioni non salvate:', e.message); // il sito continua a funzionare con quelle in memoria
  }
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
  if (!key) state = 'manca il segreto';
  else {
    const probe = `${FILE}.prova`;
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
