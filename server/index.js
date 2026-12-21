import http from 'node:http';
import https from 'node:https';
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';
import { ensureManifest, readPointer, cleanupOld } from './manifest.js';
import { Store } from './db.js';
import { updateClarity, attachClarity, clarityVersion } from './clarity.js';
import { updateCompendium, attachCompendium, compendiumInfo } from './compendium.js';
import { sessionOf, loginRedirect, loginCallback, logout } from './auth.js';
import { rawProfile, buildPlayer } from './player.js';

const isLocal = (req) => /^(::1|127\.0\.0\.1|::ffff:127\.0\.0\.1)$/.test(req.socket.remoteAddress || '');

let store = null;
let updating = null;
let lastError = null;
let phase = null; // fase dell'aggiornamento in corso, per la schermata di caricamento

async function update(force = false) {
  if (updating) return updating;
  updating = (async () => {
    try {
      const { pointer, updated } = await ensureManifest({ force, onPhase: (name, info = {}) => { phase = { name, ...info }; } });
      if (updated || !store) {
        const old = store;
        store = new Store(pointer);
        old?.close();
        cleanupOld(pointer);
        console.log(`Manifest attivo: ${pointer.version} (${pointer.locale})`);
      }
      lastError = null;
      return { updated, version: pointer.version };
    } catch (e) {
      lastError = e.message;
      console.error('Aggiornamento manifest fallito:', e.message);
      throw e;
    } finally { updating = null; phase = null; }
  })();
  return updating;
}

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json' };

function send(res, code, body, type = 'application/json; charset=utf-8') {
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-cache' });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}

function serveStatic(res, urlPath) {
  const rel = urlPath === '/' ? 'index.html' : decodeURIComponent(urlPath).replace(/^\/+/, '');
  const file = path.resolve(config.publicDir, rel);
  if (!file.startsWith(config.publicDir) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    return send(res, 200, fs.readFileSync(path.join(config.publicDir, 'index.html')), MIME['.html']);
  }
  send(res, 200, fs.readFileSync(file), MIME[path.extname(file)] || 'application/octet-stream');
}

async function api(req, res, url) {
  const parts = url.pathname.split('/').filter(Boolean).slice(1); // senza "api"
  const q = Object.fromEntries(url.searchParams);

  if (parts[0] === 'update' && req.method === 'POST') {
    const ip = req.socket.remoteAddress || '';
    if (!/^(::1|127\.0\.0\.1|::ffff:127\.0\.0\.1)$/.test(ip)) return send(res, 403, { error: 'Solo da localhost' });
    return send(res, 200, await update(q.force === '1'));
  }
  if (parts[0] === 'status') {
    return send(res, 200, { ready: !!store, updating: !!updating, phase, error: lastError, clarity: clarityVersion(), compendium: compendiumInfo(), ...(store ? store.meta() : {}) });
  }
  // Giocatore: sessione Bungie oppure, solo in locale, il profilo di prova (DEMO_PROFILE).
  if (parts[0] === 'me') {
    const session = sessionOf(req);
    const demo = !session && !!config.demoProfile && isLocal(req);
    if (parts[1] === 'logout' && req.method === 'POST') return logout(req, res);
    if (!parts[1]) {
      return send(res, 200, {
        loginEnabled: config.loginEnabled, https: config.https, demo,
        user: session ? { ...session.user, membership: session.membership && { type: session.membership.membershipType, name: session.membership.displayName } } : null,
      });
    }
    if (parts[1] === 'profile') {
      if (!session && !demo) return send(res, 401, { error: 'Accedi con Bungie per vedere i tuoi personaggi' });
      if (!store) return send(res, 503, { error: 'Manifest non ancora pronto' });
      try {
        return send(res, 200, { demo, ...buildPlayer(store, await rawProfile(session, q.refresh === '1')) });
      } catch (e) {
        return send(res, e.status || 502, { error: e.code === 5 ? 'Le API di Bungie sono in manutenzione: riprova più tardi.' : e.message });
      }
    }
  }
  if (!store) return send(res, 503, { error: updating ? 'Download del manifest in corso…' : (lastError || 'Manifest non disponibile') });

  switch (parts[0]) {
    case 'tables': return send(res, 200, store.tables());
    case 'search': return send(res, 200, store.search(q));
    case 'facets': return send(res, 200, store.facets(q));
    case 'lookup': return send(res, 200, store.lookup(parts[1]));
    case 'sections': return send(res, 200, store.sections());
    case 'keywords': return send(res, 200, store.keywords());
    // Builder: sottoclassi ed esotiche di una classe (0 Titano, 1 Cacciatore, 2 Stregone).
    case 'builder': {
      const cls = Number(q.cls);
      if (![0, 1, 2].includes(cls)) return send(res, 400, { error: 'Classe non valida' });
      const list = (p) => store.search({ ...p, dedupe: 1, limit: 500, sort: 'name' }).rows;
      return send(res, 200, {
        subclasses: list({ sec: 'sottoclassi', secTab: 'sottoclassi', cls }),
        exoticArmor: list({ sec: 'armature', tier: 6, cls }),
        exoticWeapons: list({ sec: 'armi', tier: 6 }),
      });
    }
    // Parole chiave di più oggetti insieme (?ids=a,b,c), per le sinergie del builder.
    case 'kwfor': return send(res, 200, Object.fromEntries(String(q.ids || '').split(',').filter(Boolean).slice(0, 80).map(id => [id, store.keywordsFor(id)])));
    case 'keyword': {
      const data = store.keyword(parts[1]);
      return data ? send(res, 200, data) : send(res, 404, { error: 'Parola chiave sconosciuta' });
    }
    case 'section': {
      const data = store.section(parts[1], q);
      return data ? send(res, 200, data) : send(res, 404, { error: 'Sezione sconosciuta' });
    }
    case 'node': {
      const data = store.node(parts[1]);
      return data ? send(res, 200, data) : send(res, 404, { error: 'Nodo non trovato' });
    }
    case 'usedby': {
      const [, tbl, id] = parts;
      if (!store.hasTable(tbl)) return send(res, 404, { error: 'Tabella sconosciuta' });
      return send(res, 200, store.usedBy(tbl, id, { limit: Math.min(Number(q.limit) || 60, 1000), all: !!q.all }));
    }
    case 'def': {
      const [, tbl, id] = parts;
      if (!store.hasTable(tbl)) return send(res, 404, { error: 'Tabella sconosciuta' });
      const def = store.getDef(tbl, id);
      if (!def) return send(res, 404, { error: 'Definizione non trovata' });
      return send(res, 200, {
        tbl, id, def, refs: store.refsFor(def),
        item: tbl === 'DestinyInventoryItemDefinition' ? attachCompendium(attachClarity(store.item(id))) : null,
        activity: tbl === 'DestinyActivityDefinition' ? { ...store.activity(def), variants: store.variants(tbl, id) } : null,
        record: tbl === 'DestinyRecordDefinition' ? store.record(def) : null,
        crumbs: def.parentNodeHashes?.length ? store.crumbs(def) : null,
      });
    }
  }
  send(res, 404, { error: 'Endpoint sconosciuto' });
}

async function handler(req, res) {
  const url = new URL(req.url, 'http://localhost');
  try {
    if (url.pathname === '/auth/login') {
      if (!config.loginEnabled) return send(res, 503, { error: 'Accesso con Bungie non configurato (BUNGIE_API_KEY e BUNGIE_CLIENT_ID nel .env)' });
      return loginRedirect(res);
    }
    if (url.pathname === '/auth/callback') return await loginCallback(req, res, url);
    if (url.pathname.startsWith('/api/')) await api(req, res, url);
    else serveStatic(res, url.pathname);
  } catch (e) {
    console.error(e);
    send(res, 500, { error: e.message });
  }
}

// Con HTTPS=1 e un certificato (npm run cert) il server parte in https: Bungie accetta solo indirizzi di ritorno https.
const server = config.https
  ? https.createServer({ key: fs.readFileSync(config.httpsKey), cert: fs.readFileSync(config.httpsCert) }, handler)
  : http.createServer(handler);
server.listen(config.port, () => console.log(`BlueGhost su ${config.https ? 'https' : 'http'}://localhost:${config.port}${config.loginEnabled ? ' (accesso con Bungie attivo)' : ''}`));

// Descrizioni della community (Clarity): all'avvio e poi insieme ai controlli del manifest.
updateClarity().then(() => updateCompendium());
setInterval(() => updateClarity().then(() => updateCompendium()), config.checkIntervalHours * 3600e3);

// Usa subito i dati già scaricati, poi controlla se c'è una versione nuova.
const existing = readPointer();
if (existing && fs.existsSync(existing.world) && fs.existsSync(existing.catalog)) {
  store = new Store(existing);
  console.log(`Manifest locale: ${existing.version}`);
}
update().catch(() => {});
setInterval(() => update().catch(() => {}), config.checkIntervalHours * 3600e3);
