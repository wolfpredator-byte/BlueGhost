// Accesso con Bungie (OAuth 2.0, https://github.com/Bungie-net/api/wiki/OAuth-Documentation).
// I token restano sul server: il browser ha solo un cookie di sessione casuale (HttpOnly).
// Le sessioni sopravvivono ai riavvii in un file cifrato (server/sessions.js).
import crypto from 'node:crypto';
import { config } from './config.js';
import { getSession, addSession, removeSession, saveSessions, endSession, allSessions } from './sessions.js';

const AUTHORIZE = 'https://www.bungie.net/it/OAuth/Authorize';
const TOKEN = 'https://www.bungie.net/platform/app/oauth/token/';
const COOKIE = 'bg_sid';
const STATE_COOKIE = 'bg_state';
const NEXT_COOKIE = 'bg_next'; // dove tornare dopo l'accesso: solo la pagina di consenso per Claude
const SITE_COOKIE = 'bg_site'; // questo accesso è quello del sito per i negozi (shops.js), non di una persona
const SESSION_DAYS = 30;

export function parseCookies(req) {
  const out = {};
  for (const part of (req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

// Online il sito sta dietro un proxy (Railway) che riceve https e lo segnala in un'intestazione.
const isHttps = (req) => config.https || String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() === 'https';
function cookie(req, name, value, maxAge) {
  return `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${isHttps(req) ? '; Secure' : ''}`;
}

export const sessionOf = (req) => getSession(parseCookies(req)[COOKIE]);
// Impronta del cookie di sessione, per legare un modulo a chi l'ha aperto.
export const sessionTag = (req) => crypto.createHash('sha256').update(`modulo ${parseCookies(req)[COOKIE] || ''}`).digest('hex');
const nextOf = (req) => {
  const to = Buffer.from(parseCookies(req)[NEXT_COOKIE] || '', 'base64url').toString('utf8');
  return /^\/oauth\/authorize\?[\x21-\x7e]*$/.test(to) ? to : '/#/me';
};

// Sessione aperta di un account preciso, la più recente: la usano gli strumenti per Claude, che non hanno il cookie.
export const sessionOfAccount = (id) => allSessions().filter(s => s.membership?.membershipId === id).at(-1) || null;

// 1. Il browser va su Bungie con uno "state" casuale, che torna indietro e si confronta col cookie (contro le richieste false).
export function loginRedirect(req, res, next = '', site = false) {
  const state = crypto.randomBytes(16).toString('hex');
  res.writeHead(302, {
    Location: `${AUTHORIZE}?client_id=${encodeURIComponent(config.clientId)}&response_type=code&state=${state}`,
    'Set-Cookie': [cookie(req, STATE_COOKIE, state, 600), cookie(req, NEXT_COOKIE, Buffer.from(next).toString('base64url'), next ? 600 : 0), cookie(req, SITE_COOKIE, site ? '1' : '', site ? 600 : 0)],
  });
  res.end();
}

async function tokenRequest(params) {
  const headers = { 'Content-Type': 'application/x-www-form-urlencoded', 'X-API-Key': config.apiKey };
  const body = new URLSearchParams(params);
  // Client "Confidential": credenziali nell'intestazione. "Public": solo l'id nel corpo (e niente token di rinnovo).
  if (config.clientSecret) headers.Authorization = 'Basic ' + Buffer.from(`${config.clientId}:${config.clientSecret}`).toString('base64');
  else body.set('client_id', config.clientId);
  const res = await fetch(TOKEN, { method: 'POST', headers, body });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) {
    throw Object.assign(new Error(data.error_description || data.error || `token HTTP ${res.status}`), { rejected: res.status === 400 || res.status === 401 });
  }
  const now = Date.now();
  return {
    access: data.access_token, accessExp: now + (data.expires_in - 60) * 1000,
    refresh: data.refresh_token || null, refreshExp: data.refresh_token ? now + (data.refresh_expires_in - 60) * 1000 : 0,
  };
}

// Rinnovo del token: uno solo alla volta per sessione, perché Bungie può cambiare anche il token di rinnovo.
function renew(session) {
  session.renewing ||= tokenRequest({ grant_type: 'refresh_token', refresh_token: session.refresh })
    .then(t => { Object.assign(session, t); (session.save || saveSessions)(); })
    .catch(e => {
      if (!e.rejected) throw e;
      session.drop ? session.drop() : endSession(session);
      throw Object.assign(new Error('Sessione scaduta: accedi di nuovo'), { status: 401 });
    })
    .finally(() => { session.renewing = null; });
  return session.renewing;
}

// Chiamata all'API Bungie per conto dell'utente, rinnovando il token se è scaduto.
// Con body la chiamata è un'azione (POST): sposta, equipaggia, inserisci.
export async function bungie(session, urlPath, body = null) {
  if (Date.now() > session.accessExp) {
    if (!session.refresh || Date.now() > session.refreshExp) throw Object.assign(new Error('Sessione scaduta: accedi di nuovo'), { status: 401 });
    await renew(session);
  }
  const headers = { 'X-API-Key': config.apiKey, Authorization: `Bearer ${session.access}`, ...(body ? { 'Content-Type': 'application/json' } : {}) };
  const res = await fetch(config.bungieBase + urlPath, body ? { method: 'POST', headers, body: JSON.stringify(body) } : { headers });
  const data = await res.json().catch(() => ({}));
  if (data.ErrorCode !== 1) {
    // 1665 = profilo privato; 5 = API in manutenzione.
    throw Object.assign(new Error(data.Message || `Bungie HTTP ${res.status}`), { status: res.status === 401 ? 401 : 502, code: data.ErrorCode, throttle: data.ThrottleSeconds });
  }
  return data.Response;
}

// Account Destiny da usare: quello del Cross Save se attivo, altrimenti il primario, altrimenti il primo.
function pickMembership(r) {
  const list = r.destinyMemberships || [];
  const cross = list.find(m => m.crossSaveOverride && m.crossSaveOverride === m.membershipType);
  return cross || list.find(m => m.membershipId === r.primaryMembershipId) || list[0] || null;
}

// 2. Bungie torna con ?code&state: si scambia il codice con i token e si crea la sessione.
// onSite: cosa fare con l'accesso del sito. Restituisce l'errore, o niente se è andato bene.
export async function loginCallback(req, res, url, onSite) {
  const site = parseCookies(req)[SITE_COOKIE] === '1';
  const state = parseCookies(req)[STATE_COOKIE];
  const fail = (msg) => {
    res.writeHead(302, { Location: `/#/${site ? 'negozi' : 'accesso'}?errore=${encodeURIComponent(msg)}`, 'Set-Cookie': [cookie(req, STATE_COOKIE, '', 0), cookie(req, NEXT_COOKIE, '', 0), cookie(req, SITE_COOKIE, '', 0)] });
    res.end();
  };
  if (!state || state !== url.searchParams.get('state')) return fail('Richiesta di accesso non valida o scaduta: riprova.');
  const code = url.searchParams.get('code');
  if (!code) return fail(url.searchParams.get('error_description') || 'Accesso annullato.');
  try {
    const session = { ...(await tokenRequest({ grant_type: 'authorization_code', code })), cache: null };
    const r = await bungie(session, '/Platform/User/GetMembershipsForCurrentUser/');
    session.user = {
      name: r.bungieNetUser?.cachedBungieGlobalDisplayName
        ? `${r.bungieNetUser.cachedBungieGlobalDisplayName}#${String(r.bungieNetUser.cachedBungieGlobalDisplayNameCode ?? '').padStart(4, '0')}`
        : r.bungieNetUser?.displayName || '',
      avatar: r.bungieNetUser?.profilePicturePath || '',
    };
    session.memberships = (r.destinyMemberships || []).map(m => ({ type: m.membershipType, id: m.membershipId, name: m.displayName }));
    session.membership = pickMembership(r);
    if (!session.membership) return fail('Nessun account Destiny 2 collegato a questo account Bungie.');
    // L'accesso del sito non apre nessuna sessione: chi è già entrato resta com'era.
    if (site) {
      const error = onSite(session);
      if (error) return fail(error);
      res.writeHead(302, { Location: '/#/venditori', 'Set-Cookie': [cookie(req, STATE_COOKIE, '', 0), cookie(req, SITE_COOKIE, '', 0)] });
      return res.end();
    }
    const sid = addSession(session, SESSION_DAYS);
    res.writeHead(302, { Location: nextOf(req), 'Set-Cookie': [cookie(req, COOKIE, sid, SESSION_DAYS * 86400), cookie(req, STATE_COOKIE, '', 0), cookie(req, NEXT_COOKIE, '', 0)] });
    res.end();
  } catch (e) {
    console.error('Accesso Bungie non riuscito:', e.message);
    fail(`Accesso non riuscito: ${e.message}`);
  }
}

export function logout(req, res) {
  removeSession(parseCookies(req)[COOKIE]);
  res.writeHead(200, { 'Content-Type': 'application/json', 'Set-Cookie': cookie(req, COOKIE, '', 0) });
  res.end('{"ok":true}');
}
