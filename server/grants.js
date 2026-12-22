// Permessi dati a Claude: chi (account Bungie), a quale programma, fino a quando. I token di Bungie non stanno qui.
// Il token di accesso dura un'ora ed è firmato; quello di rinnovo si usa una volta sola e se ne conserva solo l'impronta.
import crypto from 'node:crypto';
import { vault, keyFor, sha256 } from './vault.js';

const HOUR = 3600e3, DAY = 86400e3;
const ACCESS_FOR = HOUR, GRANT_FOR = 90 * DAY, MAX_PER_ACCOUNT = 8;
const RETRY_WINDOW = 2 * 60e3; // risposta persa per strada: il vecchio token di rinnovo vale ancora un momento

const box = vault('grants.enc', 'grants-v1', 'Autorizzazioni di Claude');
const signKey = keyFor('mcp-sign-v1');
let loaded = null;
const all = () => loaded ??= new Map(box.read().filter(g => Date.now() < g.until).map(g => [g.id, g]));
const save = () => box.write([...all().values()]);

// ---------- firme ----------

const mac = (use, body) => crypto.createHmac('sha256', signKey).update(`${use}\n${body}`).digest('base64url');
export const same = (a, b) => typeof a === 'string' && typeof b === 'string' && crypto.timingSafeEqual(Buffer.from(sha256(a)), Buffer.from(sha256(b)));
export function sign(use, data) {
  const body = Buffer.from(JSON.stringify(data)).toString('base64url');
  return `${body}.${mac(use, body)}`;
}
export function verify(use, token) {
  const [body, sig, extra] = String(token || '').split('.');
  if (!body || !sig || extra !== undefined || !same(sig, mac(use, body))) return null;
  try { return JSON.parse(Buffer.from(body, 'base64url').toString('utf8')); } catch { return null; }
}

// ---------- permessi ----------

function issue(g) {
  const refresh = `${g.id}.${crypto.randomBytes(32).toString('base64url')}`;
  g.refresh = sha256(refresh);
  g.until = Date.now() + GRANT_FOR;
  save();
  return {
    access_token: sign('access', { g: g.id, a: g.resource, e: Date.now() + ACCESS_FOR }),
    token_type: 'Bearer', expires_in: ACCESS_FOR / 1000, refresh_token: refresh, scope: 'read',
  };
}

export function createGrant({ account, client, clientId, resource }) {
  const g = { id: crypto.randomBytes(12).toString('hex'), account, client, clientId: sha256(clientId), resource, created: Date.now(), lastUse: null };
  all().set(g.id, g);
  // I collegamenti più vecchi lasciano il posto: chi ricollega Claude molte volte non accumula permessi dimenticati.
  const mine = [...all().values()].filter(x => x.account === account);
  for (const old of mine.slice(0, Math.max(0, mine.length - MAX_PER_ACCOUNT))) all().delete(old.id);
  return { id: g.id, tokens: issue(g) };
}

export function grantOf(accessToken, resource) {
  const t = verify('access', accessToken);
  const g = t && t.a === resource && Date.now() < t.e ? all().get(t.g) : null;
  return g && Date.now() < g.until ? g : null;
}

// alive dice se l'account ha ancora una sessione Bungie: senza, Claude deve rifare l'accesso.
export function refreshGrant(token, clientId, alive) {
  const g = all().get(String(token || '').split('.')[0]), given = sha256(String(token || ''));
  if (!g || Date.now() >= g.until || !same(g.clientId, sha256(String(clientId || '')))) return null;
  if (!same(given, g.refresh)) {
    if (!g.prev || !same(given, g.prev)) return null;
    // Un token di rinnovo già usato che ricompare può essere stato rubato: si chiude tutto il collegamento.
    if (Date.now() - g.prevAt > RETRY_WINDOW) { revokeGrant(g.id); return null; }
  }
  if (!alive(g.account)) return null;
  g.prev = given;
  g.prevAt = Date.now();
  return issue(g);
}

export function revokeGrant(id, account = null) {
  const g = all().get(id);
  if (!g || (account && g.account !== account)) return false;
  all().delete(id);
  save();
  return true;
}
// Revoca chiesta dal programma stesso (RFC 7009), con il token di rinnovo o di accesso.
export function revokeToken(token) {
  const access = verify('access', token);
  if (access) return revokeGrant(access.g);
  const g = all().get(String(token || '').split('.')[0]);
  return !!g && same(sha256(String(token)), g.refresh) && revokeGrant(g.id);
}
export const grantsOf = (account) => [...all().values()].filter(g => g.account === account && Date.now() < g.until)
  .map(({ id, client, created, lastUse }) => ({ id, client, created, lastUse })).reverse();
export function cleanGrants() {
  const before = all().size;
  for (const [id, g] of all()) if (Date.now() >= g.until) all().delete(id);
  if (all().size !== before) save();
}
