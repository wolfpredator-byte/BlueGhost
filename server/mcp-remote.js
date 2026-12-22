// Claude collegato al sito online: accesso OAuth 2.1 (il sito fa da server di autorizzazione) e strumenti su /mcp.
// Specifica: https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization
// Giro: Claude si registra → la persona accede con Bungie e dà il consenso qui → codice → token → /mcp.
import crypto from 'node:crypto';
import { config } from './config.js';
import { sessionOf, sessionOfAccount, loginRedirect, sessionTag } from './auth.js';
import { extendSession } from './sessions.js';
import { createGrant, grantOf, refreshGrant, revokeGrant, revokeToken, sign, verify, same } from './grants.js';
import { answer, rpcError, VERSIONS } from './mcp-protocol.js';

const BASE = config.publicUrl, RESOURCE = `${BASE}/mcp`;
const META = `${BASE}/.well-known/oauth-protected-resource/mcp`;
const HOSTED = ['https://claude.ai/api/mcp/auth_callback', 'https://claude.com/api/mcp/auth_callback'];
const ORIGINS = new Set([new URL(BASE).origin, 'https://claude.ai', 'https://claude.com']);
const CODE_FOR = 5 * 60e3, SESSION_DAYS = 30, MAX_URL = 2800;
const CALLS_PER_MINUTE = 60, MAX_TOGETHER = 4;

const json = (res, code, body, headers = {}) => {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
  res.end(body === null ? '' : JSON.stringify(body));
};
async function readBody(req, max) {
  const chunks = [];
  let size = 0;
  for await (const c of req) { size += c.length; if (size > max) throw Object.assign(new Error('Richiesta troppo grande'), { status: 413 }); chunks.push(c); }
  return Buffer.concat(chunks).toString('utf8');
}
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

// ---------- programmi ammessi ----------

// Solo Claude: le app (claude.ai) e i programmi sul computer della persona, come Claude Code, che usano una porta qualsiasi.
function redirectKind(uri) {
  if (HOSTED.includes(uri)) return 'app';
  let u;
  try { u = new URL(uri); } catch { return null; }
  return u.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname) && !u.username && !u.password && !u.hash ? 'computer' : null;
}
const noPort = (uri) => { const u = new URL(uri); u.port = ''; return u.href; };
const matches = (registered, uri) => registered === uri
  || (redirectKind(uri) === 'computer' && redirectKind(registered) === 'computer' && noPort(registered) === noPort(uri));

// L'id del programma contiene i suoi indirizzi di ritorno, firmati: registrarsi non occupa posto sul server.
const clientOf = (id) => String(id || '').startsWith('bg_') ? verify('client', String(id).slice(3)) : null;

async function register(req, res) {
  let body;
  try { body = JSON.parse(await readBody(req, 10000)); } catch (e) { return json(res, e.status || 400, { error: 'invalid_client_metadata' }); }
  const uris = body?.redirect_uris;
  if (!Array.isArray(uris) || !uris.length || uris.length > 5 || !uris.every(u => typeof u === 'string' && u.length <= 200 && redirectKind(u))) {
    return json(res, 400, { error: 'invalid_redirect_uri', error_description: 'BlueGhost accetta solo Claude' });
  }
  return json(res, 201, {
    client_id: `bg_${sign('client', { r: uris })}`, client_id_issued_at: Math.floor(Date.now() / 1000), redirect_uris: uris,
    ...(typeof body.client_name === 'string' ? { client_name: body.client_name.slice(0, 80) } : {}),
    grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], token_endpoint_auth_method: 'none',
  });
}

// ---------- consenso ----------

const codes = new Map(); // impronta del codice → cosa vale. In memoria: durano cinque minuti.
const used = new Map(); // codici già usati → permesso creato: se un codice ricompare, il permesso si chiude

function page(res, code, title, body, formTo = '') {
  res.writeHead(code, {
    'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'same-origin',
    'Content-Security-Policy': `default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; form-action 'self' ${formTo}; frame-ancestors 'none'; base-uri 'none'`,
  });
  res.end(`<!DOCTYPE html><html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} · BlueGhost</title><link rel="icon" href="/favicon.svg"><style>
body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0a0f17;color:#e6edf6;font:16px/1.5 system-ui,sans-serif}
main{box-sizing:border-box;width:min(480px,100%);padding:28px 24px;background:#131d2b;border:1px solid #22324a;border-radius:12px}
h1{font-size:22px;margin:12px 0 8px}ul{padding-left:20px}li{margin:4px 0}.m{color:#9dadc1;font-size:14px}
form{display:flex;gap:10px;flex-wrap:wrap;margin-top:20px}button{font:inherit;padding:10px 18px;border-radius:8px;border:1px solid #2d4260;background:#101824;color:inherit;cursor:pointer}
button.ok{background:#199bf5;border-color:#199bf5;color:#04101d;font-weight:600}button:focus-visible{outline:2px solid #46f0f5;outline-offset:2px}a{color:#6fc3ff}</style></head>
<body><main><img src="/favicon.svg" alt="" width="44" height="44">${body}</main></body></html>`);
}
const stop = (res, msg) => page(res, 400, 'Collegamento non riuscito', `<h1>Collegamento non riuscito</h1><p>${esc(msg)}</p><p class="m">Riparti da Claude: togli BlueGhost e aggiungilo di nuovo.</p>`);

async function authorize(req, res, url) {
  const post = req.method === 'POST';
  if (post && req.headers.origin !== new URL(BASE).origin) return stop(res, 'Richiesta non consentita da un altro sito.');
  if (url.href.length > MAX_URL) return stop(res, 'Richiesta troppo lunga.');
  const form = post ? new URLSearchParams(await readBody(req, 10000)) : null;
  const q = (k) => url.searchParams.get(k) || '';
  // Finché programma e indirizzo di ritorno non sono verificati, l'errore resta qui: mai rimandare a un indirizzo sconosciuto.
  const client = clientOf(q('client_id')), back = q('redirect_uri');
  if (!client) return stop(res, 'Programma sconosciuto.');
  if (!client.r.some(r => matches(r, back))) return stop(res, 'Indirizzo di ritorno non valido.');
  const reply = (params) => {
    const to = new URL(back);
    for (const [k, v] of Object.entries({ ...params, state: q('state'), iss: BASE })) if (v) to.searchParams.set(k, v);
    res.writeHead(303, { Location: to.href, 'Cache-Control': 'no-store' });
    res.end();
  };
  if (q('response_type') !== 'code') return reply({ error: 'unsupported_response_type' });
  if (q('code_challenge_method') !== 'S256' || !/^[\w-]{43}$/.test(q('code_challenge'))) return reply({ error: 'invalid_request', error_description: 'PKCE S256 required' });
  if (q('resource') && q('resource').replace(/\/$/, '') !== RESOURCE) return reply({ error: 'invalid_target' });

  const session = sessionOf(req);
  if (!session) return loginRedirect(req, res, url.pathname + url.search);
  // Il gettone lega il modulo a questa sessione e a questa richiesta esatta.
  const ticket = sign('consent', { s: sessionTag(req), q: crypto.createHash('sha256').update(url.search).digest('hex') });
  const kind = redirectKind(back), app = kind === 'app';
  if (!post) {
    return page(res, 200, 'Collega Claude', `<h1>Collegare Claude a BlueGhost?</h1>
<p>Stai collegando l'account <b>${esc(session.user.name)}</b> a <b>${app ? 'Claude' : 'un programma su questo computer, come Claude Code'}</b> <span class="m">(${esc(new URL(back).host)})</span>.</p>
<p>Claude potrà <b>leggere</b>:</p><ul><li>personaggi, equipaggiamento e deposito</li><li>taglie, missioni, trionfi e collezionabili</li><li>i venditori e il database del sito</li></ul>
<p>Non può spostare, equipaggiare o cancellare niente.</p>
<p class="m">Quello che Claude legge entra nella conversazione, quindi arriva ad Anthropic. I tuoi token di Bungie restano su BlueGhost. Puoi scollegarlo quando vuoi dalla pagina "Claude come Spettro".${app ? '' : ' Continua solo se hai avviato tu il collegamento.'}</p>
<form method="post"><input type="hidden" name="ticket" value="${esc(ticket)}"><button class="ok" name="ok" value="1">Consenti</button><button name="ok" value="0">Annulla</button></form>`, new URL(back).origin);
  }
  if (!same(form.get('ticket') || '', ticket)) return stop(res, 'La pagina è scaduta.');
  if (form.get('ok') !== '1') return reply({ error: 'access_denied' });
  const code = crypto.randomBytes(32).toString('base64url');
  codes.set(crypto.createHash('sha256').update(code).digest('hex'), {
    account: session.membership.membershipId, clientId: q('client_id'), back, challenge: q('code_challenge'), client: app ? 'Claude' : 'Claude Code', at: Date.now(),
  });
  return reply({ code });
}

// ---------- token ----------

async function token(req, res) {
  const no = (error, code = 400) => json(res, code, { error });
  const p = new URLSearchParams(await readBody(req, 10000));
  const clientId = p.get('client_id');
  if (!clientOf(clientId)) return no('invalid_client', 401);
  if (p.get('resource') && p.get('resource').replace(/\/$/, '') !== RESOURCE) return no('invalid_target');
  if (p.get('grant_type') === 'refresh_token') {
    const alive = (account) => {
      const s = sessionOfAccount(account);
      if (s) extendSession(s, SESSION_DAYS); // finché Claude la usa, la sessione Bungie resta aperta
      return !!s;
    };
    const t = refreshGrant(p.get('refresh_token'), clientId, alive);
    return t ? json(res, 200, t) : no('invalid_grant');
  }
  if (p.get('grant_type') !== 'authorization_code') return no('unsupported_grant_type');
  const id = crypto.createHash('sha256').update(p.get('code') || '').digest('hex'), c = codes.get(id);
  if (used.has(id)) { revokeGrant(used.get(id).grant); return no('invalid_grant'); }
  codes.delete(id); // un tentativo solo, anche se sbagliato
  const verifier = p.get('code_verifier') || '';
  if (!c || Date.now() - c.at > CODE_FOR || c.clientId !== clientId || c.back !== p.get('redirect_uri') || !/^[\w.~-]{43,128}$/.test(verifier)
    || !same(crypto.createHash('sha256').update(verifier).digest('base64url'), c.challenge) || !sessionOfAccount(c.account)) return no('invalid_grant');
  const g = createGrant({ account: c.account, client: c.client, clientId, resource: RESOURCE });
  used.set(id, { grant: g.id, at: Date.now() });
  return json(res, 200, g.tokens);
}

// ---------- strumenti ----------

const usage = new Map(); // account → richieste nell'ultimo minuto
function slot(account) {
  const now = Date.now(), u = usage.get(account) || { calls: [], running: 0 };
  u.calls = u.calls.filter(t => now - t < 60e3);
  usage.set(account, u);
  if (u.calls.length >= CALLS_PER_MINUTE || u.running >= MAX_TOGETHER) return null;
  u.calls.push(now);
  u.running++;
  return () => { u.running--; };
}

async function mcp(req, res, call) {
  if (req.headers.origin && !ORIGINS.has(req.headers.origin)) return json(res, 403, rpcError(null, -32600, 'Origine non consentita'));
  if (req.method !== 'POST') return json(res, 405, rpcError(null, -32600, 'Solo POST'), { Allow: 'POST' });
  const bearer = /^Bearer ([\w.-]+)$/i.exec(req.headers.authorization || '')?.[1];
  const grant = bearer ? grantOf(bearer, RESOURCE) : null, session = grant && sessionOfAccount(grant.account);
  if (!session) {
    return json(res, 401, { error: bearer ? 'invalid_token' : 'unauthorized' }, {
      'WWW-Authenticate': `Bearer ${bearer ? 'error="invalid_token", ' : ''}resource_metadata="${META}", scope="read"`,
    });
  }
  const version = req.headers['mcp-protocol-version'];
  if (version && !VERSIONS.includes(version)) return json(res, 400, rpcError(null, -32600, 'Versione del protocollo non supportata', { supported: VERSIONS, requested: version }));
  let msg;
  try { msg = JSON.parse(await readBody(req, 100000)); } catch (e) { return json(res, e.status || 400, rpcError(null, -32700, 'JSON non valido')); }
  grant.lastUse = Date.now();
  const out = await answer(msg, async (name, args) => {
    const release = slot(grant.account);
    if (!release) return { content: [{ type: 'text', text: 'Troppe richieste insieme a BlueGhost: aspetta un minuto e riprova.' }], isError: true };
    try { return await call(name, args, session); } finally { release(); }
  });
  if (!out) return json(res, 202, null);
  return json(res, out.error && out.id === null ? 400 : 200, out);
}

// ---------- ingresso ----------

const resourceMeta = { resource: RESOURCE, resource_name: 'BlueGhost', authorization_servers: [BASE], bearer_methods_supported: ['header'], scopes_supported: ['read'] };
const serverMeta = {
  issuer: BASE, authorization_endpoint: `${BASE}/oauth/authorize`, token_endpoint: `${BASE}/oauth/token`, registration_endpoint: `${BASE}/oauth/register`,
  revocation_endpoint: `${BASE}/oauth/revoke`, response_types_supported: ['code'], response_modes_supported: ['query'], grant_types_supported: ['authorization_code', 'refresh_token'],
  code_challenge_methods_supported: ['S256'], token_endpoint_auth_methods_supported: ['none'], revocation_endpoint_auth_methods_supported: ['none'],
  scopes_supported: ['read'], authorization_response_iss_parameter_supported: true,
};

export const isRemotePath = (p) => p === '/mcp' || p.startsWith('/oauth/') || p.startsWith('/.well-known/');
export async function remote(req, res, url, call) {
  const p = url.pathname, get = req.method === 'GET', post = req.method === 'POST';
  if (!config.loginEnabled) return json(res, 404, { error: 'not_found' });
  try {
    if (p === '/mcp') return await mcp(req, res, call);
    if (get && /^\/\.well-known\/oauth-protected-resource(\/mcp)?$/.test(p)) return json(res, 200, resourceMeta);
    if (get && p === '/.well-known/oauth-authorization-server') return json(res, 200, serverMeta);
    if (post && p === '/oauth/register') return await register(req, res);
    if ((get || post) && p === '/oauth/authorize') return await authorize(req, res, url);
    if (post && p === '/oauth/token') return await token(req, res);
    if (post && p === '/oauth/revoke') { revokeToken(new URLSearchParams(await readBody(req, 10000)).get('token')); return json(res, 200, {}); }
  } catch (e) {
    if (e.status) return json(res, e.status, { error: 'invalid_request' });
    throw e;
  }
  return json(res, 404, { error: 'not_found' });
}

export function cleanRemote() {
  const now = Date.now();
  for (const map of [codes, used]) for (const [id, c] of map) if (now - c.at > 2 * CODE_FOR) map.delete(id);
  for (const [a, u] of usage) if (!u.running && !u.calls.some(t => now - t < 60e3)) usage.delete(a);
}
