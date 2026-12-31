import http from 'node:http';
import https from 'node:https';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { config } from './config.js';
import { ensureManifest, readPointer, cleanupOld } from './manifest.js';
import { Store } from './db.js';
import { updateClarity, attachClarity, clarityVersion } from './clarity.js';
import { updateEnglish, englishCount } from './english.js';
import { updateCompendium, attachCompendium, compendiumInfo } from './compendium.js';
import { sessionOf, sessionOfAccount, loginRedirect, loginCallback, logout } from './auth.js';
import { cleanSessions, checkStorage, saveSessions } from './sessions.js';
import { rawProfile, buildPlayer, loadoutLooks, buildOwned, ownedFilter, OWNABLE, rawCollection } from './player.js';
import { updateRolls, warmRolls, rollsFor, rollsDate } from './rolls.js';
import { listBuilds, changeBuilds } from './builds.js';
import { liveState, decide } from './live.js';
import { advice } from './advice.js';
import { junkState, changeMarks, planLocks, runLocks } from './junk.js';
import { publicToday, personalToday } from './today.js';
import { eventsPage } from './events.js';
import { news } from './news.js';
import { vendorList } from './vendors.js';
import { publicShops, refreshShops, linkShops, unlinkShops, isOwner } from './shops.js';
import { planEquip, runPlan, wornState, restoreRequest } from './equip.js';
import { loadoutsView, loadoutsAction, adoptBuilds } from './loadouts.js';
import { briefList, activityBrief } from './activity-brief.js';
import { dimBuild } from './dim.js';
import { creatorBuilds } from './creators.js';
import { usage } from './usage.js';
import { armorMods, armorSets, spirits, artifacts, tuning, perkTexts, builderWeapon, weaponInfo, exoticEffect, slotOf, MOD_CATEGORY } from './builder.js';
import { challengePool } from './challenges.js';
import { cosmetics } from './cosmetics.js';
import { mapList, mapData, savePoint, rawPoints, foundOf } from './maps.js';
import { warmStore, warmFor } from './heavy.js';
import { remote, isRemotePath, cleanRemote } from './mcp-remote.js';
import { grantsOf, revokeGrant, cleanGrants } from './grants.js';
import { runTool, mcpConfig, linkAccount, ensureMcpKey, validKey, TOOLS } from './mcp-tools.js';
import { chaptersOf, loreIndex, loreMentions } from './lore.js';
import { loreArchive, loreEntry } from './lore-archive.js';
import { loreCategories } from './lore-categories.js';
import { triumphPage, triumphNode, triumphHome } from './triumph.js';
import { collectionNode, unlockedSet } from './collections.js';
import { activityPage, activityLoot } from './activity.js';
import { activityHub, activityWeek, activityMode, activitySearch } from './activity-hub.js';
import { loreTimeline } from './lore-timeline.js';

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
        warmStore(store);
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

// Immagini delle mappe, estratte dal gioco: stanno in content/gioco/mappe.
function serveMap(res, urlPath) {
  const name = /^\/maps\/([a-z-]+\.jpg)$/.exec(urlPath)?.[1];
  const file = name && path.join(config.gameDir, 'mappe', name);
  if (!file || !fs.existsSync(file)) return send(res, 404, { error: 'Mappa non trovata' });
  res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'max-age=3600' });
  fs.createReadStream(file).pipe(res);
}

// Pezzi del Direttore, estratti dal gioco come le mappe (scripts/mapdump/direttore.ps1).
function serveDirector(res, urlPath) {
  const name = /^\/direttore\/([0-9A-F]{8}\.(?:png|jpg)|pezzi\.json)$/.exec(urlPath)?.[1];
  const file = name && path.join(config.gameDir, 'direttore', name);
  if (!file || !fs.existsSync(file)) return send(res, 404, { error: 'Immagine non trovata' });
  res.writeHead(200, { 'Content-Type': name.endsWith('.jpg') ? 'image/jpeg' : MIME[path.extname(name)], 'Cache-Control': name.endsWith('.json') ? 'no-cache' : 'max-age=86400' });
  fs.createReadStream(file).pipe(res);
}

// Editor dei punti e collegamento con Claude: solo da questo computer e mai attraverso un proxy.
const canEditMaps = (req) => isLocal(req) && !req.headers['x-forwarded-for'] && !req.headers.forwarded;

// Claude come Spettro: stato e collegamento dell'account (dalla pagina), esecuzione degli strumenti (da server/mcp.js).
// The last few things Claude looked up and the last build it prepared, for the page's feed and the site's Ghost.
// Memory only, never on disk, and one per account: online nobody sees what someone else's Claude is doing.
const mcpActivity = new Map(); // account, or 'local' for Claude on this computer
const activityOf = (who) => { const a = mcpActivity.get(who); return { lastUse: a?.at || null, recent: a?.recent || [], build: a?.build || null }; };
function noteMcpCall(who, name, args) {
  const a = mcpActivity.get(who) || { recent: [], build: null };
  const title = TOOLS.find(t => t.name === name)?.annotations.title || name;
  const hint = Object.values(args || {}).find(v => typeof v === 'string' && v.trim())?.trim().slice(0, 48) || '';
  a.at = Date.now();
  a.recent = [{ tool: name, title, hint, at: a.at }, ...a.recent].slice(0, 8);
  mcpActivity.delete(who);
  mcpActivity.set(who, a);
  if (mcpActivity.size > 500) mcpActivity.delete(mcpActivity.keys().next().value);
}
function noteMcpBuild(who, out) {
  try {
    const r = JSON.parse(out?.content?.[0]?.text || 'null');
    const hash = /#\/b\?[^\s"]*/.exec(r?.link || '')?.[0], a = mcpActivity.get(who);
    if (out.isError || !hash || !a) return;
    const b = r.build || {};
    a.build = { at: Date.now(), hash, nome: new URLSearchParams(hash.split('?')[1]).get('n') || '',
      classe: b.classe || '', sottoclasse: b.sottoclasse || '', esotiche: [b.armatura_esotica, b.arma_esotica].filter(Boolean),
      scelte: (b.scelte || []).length, avvisi: (r.avvisi || []).length };
  } catch { /* not a build */ }
}
async function runMcp(who, name, args, session = null) {
  noteMcpCall(who, name, args);
  const out = await runTool(store, name, args, session);
  if (name === 'crea_build') noteMcpBuild(who, out);
  return out;
}
// Claude collegato al sito online (server/mcp-remote.js): legge solo i dati della sessione legata al suo permesso.
const NOT_READY = 'I dati di Destiny si stanno ancora scaricando: riprova tra poco.';
const callRemote = async (name, args, session) => store ? runMcp(session.membership.membershipId, name, args, session)
  : { content: [{ type: 'text', text: NOT_READY }], isError: true };
async function mcpApi(req, res, what) {
  const local = canEditMaps(req);
  if (!what) {
    const session = sessionOf(req);
    if (!local) {
      const mine = session?.membership.membershipId;
      return send(res, 200, { local, url: config.loginEnabled ? `${config.publicUrl}/mcp` : null, user: session?.user.name || null,
        ...(mine ? { grants: grantsOf(mine), ...activityOf(mine) } : {}) });
    }
    const { account } = mcpConfig();
    return send(res, 200, { local, script: path.join(config.root, 'server', 'mcp.js'), linked: !!account, active: !!(account && sessionOfAccount(account)),
      user: session?.user.name || null, mine: !!account && session?.membership.membershipId === account, ...activityOf('local') });
  }
  if (what === 'revoke' && req.method === 'POST') {
    let from = '';
    try { from = new URL(req.headers.origin).host; } catch { /* assente */ }
    if (from !== req.headers.host) return send(res, 403, { error: 'Richiesta non consentita da un altro sito' });
    const session = sessionOf(req);
    if (!session) return send(res, 401, { error: 'Accedi con Bungie per gestire i collegamenti' });
    const body = await readJson(req);
    return revokeGrant(String(body?.id || ''), session.membership.membershipId) ? send(res, 200, { ok: true }) : send(res, 404, { error: 'Collegamento non trovato' });
  }
  if (!local || req.method !== 'POST') return send(res, 403, { error: 'Solo dal computer dove gira BlueGhost' });
  if (what === 'call') {
    // La chiave sta in un'intestazione: una pagina web aperta nel browser non può mandarla.
    if (req.headers.origin || !validKey(req.headers['x-blueghost-key'])) return send(res, 403, { error: 'Chiave non valida' });
    if (!store) return send(res, 503, { error: NOT_READY });
    try {
      const body = await readJson(req);
      return send(res, 200, await runMcp('local', body?.name, body?.arguments));
    } catch (e) {
      if (!e.status) throw e;
      return send(res, e.status, { error: e.message });
    }
  }
  let origin = '';
  try { origin = new URL(req.headers.origin).host; } catch { /* assente */ }
  if (origin !== req.headers.host) return send(res, 403, { error: 'Richiesta non consentita da un altro sito' });
  if (what === 'unlink') { linkAccount(null); return send(res, 200, { ok: true }); }
  const session = sessionOf(req);
  if (what !== 'link') return send(res, 404, { error: 'Endpoint sconosciuto' });
  if (!session) return send(res, 401, { error: 'Accedi con Bungie per collegare il tuo account' });
  linkAccount(session.membership.membershipId);
  return send(res, 200, { ok: true });
}

function serveStatic(res, urlPath) {
  const rel = urlPath === '/' ? 'index.html' : decodeURIComponent(urlPath).replace(/^\/+/, '');
  const file = path.resolve(config.publicDir, rel);
  if (!file.startsWith(config.publicDir) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    return send(res, 200, fs.readFileSync(path.join(config.publicDir, 'index.html')), MIME['.html']);
  }
  send(res, 200, fs.readFileSync(file), MIME[path.extname(file)] || 'application/octet-stream');
}

async function readJson(req, max = 20000) {
  let text = '';
  for await (const chunk of req) { text += chunk; if (text.length > max) throw Object.assign(new Error('Richiesta troppo grande'), { status: 413 }); }
  try { return JSON.parse(text); } catch { throw Object.assign(new Error('Richiesta non valida'), { status: 400 }); }
}

// Equipaggiare: /plan prepara i passi e li tiene sul server, /run esegue solo un piano già mostrato (una volta, entro 5 minuti).
const demoSession = { demo: true };
async function equipApi(req, res, session, step) {
  // Solo dalle pagine del sito: un'altra pagina non deve poter muovere oggetti con la tua sessione.
  let origin = '';
  try { origin = new URL(req.headers.origin).host; } catch { /* assente */ }
  if (origin !== req.headers.host) return send(res, 403, { error: 'Richiesta non consentita da un altro sito' });
  const body = await readJson(req);
  const s = session || demoSession;
  if (step === 'plan') {
    const id = (x) => /^\d{1,20}$/.test(String(x));
    const request = {
      character: String(body.character || ''),
      items: (Array.isArray(body.items) ? body.items : []).map(String).filter(id).slice(0, 8),
      subclass: body.subclass && id(body.subclass.hash) ? {
        hash: String(body.subclass.hash),
        plugs: (Array.isArray(body.subclass.plugs) ? body.subclass.plugs : []).slice(0, 30).map(p => ({ i: Number(p.i), hashes: (Array.isArray(p.hashes) ? p.hashes : []).map(String).filter(id).slice(0, 10) })),
      } : null,
      mods: (Array.isArray(body.mods) ? body.mods : []).map(Number).filter(m => Number.isInteger(m) && m >= 0 && m < 6).slice(0, 5),
      armorMods: Object.fromEntries(Object.keys(MOD_CATEGORY).map(k => [k, (Array.isArray(body.armorMods?.[k]) ? body.armorMods[k] : []).map(String).filter(id).slice(0, 3)])),
      tuning: Object.fromEntries(Object.keys(MOD_CATEGORY).filter(k => id(body.tuning?.[k])).map(k => [k, String(body.tuning[k])])),
    };
    const slot = (n) => Number.isInteger(n) && n >= 0 && n < 30;
    if (slot(body.loadout)) request.loadout = body.loadout;
    else if (slot(body.snapshot?.index)) request.snapshot = { index: body.snapshot.index, hashes: (Array.isArray(body.snapshot.hashes) ? body.snapshot.hashes : []).map(String).filter(id).slice(0, 3) };
    request.guns = (Array.isArray(body.guns) ? body.guns : []).slice(0, 3).filter(g => id(g?.hash)).map(g => ({ hash: String(g.hash), perks: (Array.isArray(g.perks) ? g.perks : []).map(String).filter(id).slice(0, 10) }));
    if (Array.isArray(body.pull)) request.pull = body.pull.map(String).filter(k => /^h?\d{1,20}$/.test(k)).slice(0, 30);
    let ask = request;
    if (body.undo) {
      const old = s.undo?.[request.character];
      if (!old) return send(res, 409, { error: 'Non c\'è un equipaggiamento di prima a cui tornare.' });
      ask = restoreRequest(request.character, old.worn);
    }
    const raw = await rawProfile(session, true);
    const { steps, problems } = planEquip(store, raw, ask);
    // Quello che si ha addosso adesso: se il piano lo cambia, ci si può tornare.
    const worn = steps.some(x => ['equip', 'plug', 'loadout'].includes(x.type)) ? wornState(store, raw, request.character) : null;
    s.plan = { id: crypto.randomUUID(), at: Date.now(), request: ask, steps, worn };
    return send(res, 200, { id: s.plan.id, demo: !session, steps: steps.map(x => ({ type: x.type, text: x.text })), problems });
  }
  if (s.running) return send(res, 409, { error: 'Sto già equipaggiando una build: aspetta che finisca.' });
  const plan = s.plan;
  if (!plan || plan.id !== body.id || Date.now() - plan.at > 5 * 60e3) return send(res, 409, { error: 'Il piano è scaduto: controlla di nuovo cosa cambia.' });
  s.plan = null;
  s.running = true;
  // Una riga JSON per ogni passo finito, così la pagina mostra l'avanzamento.
  res.writeHead(200, { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store' });
  const line = (o) => { if (!res.destroyed) res.write(JSON.stringify(o) + '\n'); };
  try {
    if (!session) {
      for (const [n] of plan.steps.entries()) { await new Promise(r => setTimeout(r, 150)); line({ step: n, ok: true }); }
      line({ end: true, demo: true });
    } else {
      let changed = false;
      const { blocked } = await runPlan(session, plan.steps, (n, r) => {
        if (r.ok && plan.worn && !changed && ['equip', 'plug', 'loadout'].includes(plan.steps[n].type)) {
          changed = true;
          s.undo = { ...s.undo, [plan.request.character]: { at: Date.now(), worn: plan.worn } };
          saveSessions();
        }
        line({ step: n, ...r });
      });
      // Controllo finale sul profilo vero. Cambiando gli aspetti il gioco può svuotare dei frammenti: si rimettono una volta sola.
      let left = null;
      try {
        await new Promise(r => setTimeout(r, 1500));
        left = planEquip(store, await rawProfile(session, true), plan.request).steps;
        const again = left.filter(x => x.type === 'plug');
        if (!blocked && again.length && again.length === left.length) {
          await runPlan(session, again, () => {});
          await new Promise(r => setTimeout(r, 1500));
          left = planEquip(store, await rawProfile(session, true), plan.request).steps;
        }
      } catch { left = null; }
      line({ end: true, left: left && left.map(x => x.text), undo: changed });
    }
  } catch (e) {
    line({ end: true, error: e.message });
  } finally {
    s.running = false;
    if (session) session.cache = null;
    res.end();
  }
}

// Lucchetti in gioco: prima il piano, poi l'esecuzione (una riga di avanzamento per volta), che si può fermare.
async function lockApi(req, res, session, step) {
  const s = session || demoSession, body = await readJson(req);
  if (step === 'stop') { s.stopLocks = true; return send(res, 200, { ok: true }); }
  if (step === 'plan') {
    const ask = { rest: body.rest === true, undo: body.undo === true ? s.lockUndo || [] : null };
    const steps = planLocks(store, session, await rawProfile(session, true), ask);
    s.lockPlan = { id: crypto.randomUUID(), at: Date.now(), ask, steps };
    return send(res, 200, { id: s.lockPlan.id, steps: steps.map(x => ({ id: x.id, lock: x.lock })) });
  }
  if (s.running) return send(res, 409, { error: 'Sto già spostando o bloccando qualcosa: aspetta che finisca.' });
  const plan = s.lockPlan;
  if (!plan || plan.id !== body.id || Date.now() - plan.at > 10 * 60e3) return send(res, 409, { error: 'Il piano è scaduto: controlla di nuovo cosa cambia.' });
  s.lockPlan = null; s.running = true; s.stopLocks = false;
  res.writeHead(200, { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store' });
  const line = (o) => { if (!res.destroyed) res.write(JSON.stringify(o) + '\n'); };
  const changed = new Map();
  const go = (steps, from) => runLocks(session, steps, { stopped: () => s.stopLocks, onDone: (x) => { if (x) changed.set(x.id, { id: x.id, lock: !x.lock }); line({ done: x ? changed.size : from }); } });
  try {
    let error = await go(plan.steps), left = null;
    if (session) {
      // Bungie ogni tanto ne perde qualcuno: si rilegge il profilo e si riprova una volta. Si contano solo quelli del piano confermato.
      const mine = new Set(plan.steps.map(x => x.id)), again = async () => {
        await new Promise(r => setTimeout(r, 2000));
        return planLocks(store, session, await rawProfile(session, true), plan.ask).filter(x => mine.has(x.id));
      };
      try {
        left = await again();
        if (left.length && !error && !s.stopLocks) { error = await go(left, changed.size); left = await again(); }
      } catch { left = null; }
    }
    line({ end: true, demo: !session, stopped: !!s.stopLocks, error, left: left && left.map(x => x.id) });
  } catch (e) {
    line({ end: true, error: e.message });
  } finally {
    if (changed.size) s.lockUndo = [...changed.values()];
    s.running = false;
    if (session) session.cache = null;
    res.end();
  }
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
    return send(res, 200, { ready: !!store, updating: !!updating, phase, error: lastError, sessions: sessionStorage, english: englishCount(), clarity: clarityVersion(), rolls: rollsDate(), compendium: compendiumInfo(), ...(store ? store.meta() : {}) });
  }
  if (parts[0] === 'mcp') return mcpApi(req, res, parts[1]);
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
    if (parts[1] === 'owned') {
      if (!session && !demo) return send(res, 401, { error: 'Accedi con Bungie per vedere la tua collezione' });
      if (!store) return send(res, 503, { error: 'Manifest non ancora pronto' });
      try {
        await warmFor('challenges'); // stesso gruppo degli indici delle collezioni
        const sec = OWNABLE.includes(q.sezione) ? q.sezione : 'estetica';
        return send(res, 200, { demo, ...buildOwned(store, await rawCollection(session), sec) });
      } catch (e) {
        return send(res, e.status || 502, { error: e.code === 5 ? 'Le API di Bungie sono in manutenzione: riprova più tardi.' : e.message });
      }
    }
    if (parts[1] === 'equip' && req.method === 'POST' && ['plan', 'run'].includes(parts[2])) {
      if (!session && !demo) return send(res, 401, { error: 'Accedi con Bungie per equipaggiare' });
      if (!store) return send(res, 503, { error: 'Manifest non ancora pronto' });
      try { return await equipApi(req, res, session, parts[2]); } catch (e) {
        if (!e.status) throw e;
        return send(res, e.status, { error: e.code === 5 ? 'Le API di Bungie sono in manutenzione: riprova più tardi.' : e.message });
      }
    }
    // Dotazioni: GET le elenca (sito e gioco), POST { action, … } le salva, copia, elimina o le usa in gioco.
    if (parts[1] === 'loadouts') {
      if (!session && !demo) return send(res, 401, { error: 'Accedi con Bungie per vedere e salvare le tue dotazioni' });
      if (!store) return send(res, 503, { error: 'Manifest non ancora pronto' });
      try {
        if (req.method === 'POST') {
          let origin = '';
          try { origin = new URL(req.headers.origin).host; } catch { /* assente */ }
          if (origin !== req.headers.host) return send(res, 403, { error: 'Richiesta non consentita da un altro sito' });
          const body = await readJson(req);
          return send(res, 200, await loadoutsAction(store, await rawProfile(session, /^game-|snapshot|copy-game|import/.test(body.action)), session, demo, body));
        }
        const raw = await rawProfile(session, q.refresh === '1');
        adoptBuilds(store, raw, session, listBuilds(session));
        const pl = buildPlayer(store, raw), grades = new Map();
        for (const it of [...(pl.vault || []), ...(pl.characters || []).flatMap(c => [c.subclass, ...(c.weapons || []), ...(c.armor || []), ...(c.carried || [])])]) if (it?.instanceId && it.grade) grades.set(it.instanceId, it.grade);
        const undo = Object.fromEntries(Object.entries((session || demoSession).undo || {}).map(([c, u]) => [c, u.at]));
        return send(res, 200, loadoutsView(store, raw, session, demo, { grades, undo }));
      } catch (e) {
        return send(res, e.status || 502, { error: e.code === 5 ? 'Le API di Bungie sono in manutenzione: riprova più tardi.' : e.message });
      }
    }
    // Build salvate sull'account.
    if (parts[1] === 'builds') {
      if (!session && !demo) return send(res, 401, { error: 'Accedi con Bungie per salvare le build sul tuo account' });
      if (req.method !== 'POST') return send(res, 200, { builds: listBuilds(session) });
      let origin = '';
      try { origin = new URL(req.headers.origin).host; } catch { /* assente */ }
      if (origin !== req.headers.host) return send(res, 403, { error: 'Richiesta non consentita da un altro sito' });
      try { return send(res, 200, changeBuilds(session, await readJson(req, 300000))); } catch (e) {
        if (!e.status) throw e;
        return send(res, e.status, { error: e.message });
      }
    }
    // Pulizia del deposito: armi da scartare e da tenere sempre.
    if (parts[1] === 'junk') {
      if (!session && !demo) return send(res, 401, { error: 'Accedi con Bungie per pulire il deposito' });
      if (!store) return send(res, 503, { error: 'Manifest non ancora pronto' });
      let origin = '';
      try { origin = new URL(req.headers.origin).host; } catch { /* assente */ }
      if (req.method === 'POST' && origin !== req.headers.host) return send(res, 403, { error: 'Richiesta non consentita da un altro sito' });
      try {
        if (req.method === 'POST' && ['plan', 'run', 'stop'].includes(parts[2])) return await lockApi(req, res, session, parts[2]);
        const body = req.method === 'POST' ? await readJson(req, 150000) : null, raw = await rawProfile(session);
        return send(res, 200, body ? changeMarks(store, session, raw, body) : junkState(store, session, raw));
      } catch (e) {
        if (res.headersSent) throw e;
        return send(res, e.status || 502, { error: e.code === 5 ? 'Le API di Bungie sono in manutenzione: riprova più tardi.' : e.message });
      }
    }
    // Companion: ultimi oggetti ottenuti, e la decisione su uno di loro.
    if (parts[1] === 'live') {
      if (!session && !demo) return send(res, 401, { error: 'Accedi con Bungie per usare il companion' });
      if (!store) return send(res, 503, { error: 'Manifest non ancora pronto' });
      let origin = '';
      try { origin = new URL(req.headers.origin).host; } catch { /* assente */ }
      if (req.method === 'POST' && origin !== req.headers.host) return send(res, 403, { error: 'Richiesta non consentita da un altro sito' });
      try {
        if (req.method !== 'POST' && parts[2] === 'advice') return send(res, 200, { demo, ...(await advice(store, session, q.c)) });
        if (req.method !== 'POST') return send(res, 200, { demo, ...(await liveState(store, session, q.v)) });
        const s = session || demoSession;
        if (s.running) return send(res, 409, { error: 'Sto già spostando o bloccando qualcosa: aspetta che finisca.' });
        return send(res, 200, await decide(store, session, await readJson(req)));
      } catch (e) {
        return send(res, e.status || 502, { error: e.code === 5 ? 'Le API di Bungie sono in manutenzione: riprova più tardi.' : e.message });
      }
    }
    if (parts[1] === 'found') {
      if (!session && !demo) return send(res, 401, { error: 'Accesso necessario' });
      return send(res, 200, foundOf(await rawProfile(session)));
    }
    if (parts[1] === 'profile' || parts[1] === 'today') {
      if (!session && !demo) return send(res, 401, { error: 'Accedi con Bungie per vedere i tuoi personaggi' });
      if (!store) return send(res, 503, { error: 'Manifest non ancora pronto' });
      try {
        const raw = await rawProfile(session, q.refresh === '1');
        if (parts[1] === 'today') return send(res, 200, { demo, ...(await personalToday(store, session, raw, q.c)) });
        return send(res, 200, { demo, ...buildPlayer(store, raw), undo: Object.fromEntries(Object.entries((session || demoSession).undo || {}).map(([c, u]) => [c, u.at])) });
      } catch (e) {
        return send(res, e.status || 502, { error: e.code === 5 ? 'Le API di Bungie sono in manutenzione: riprova più tardi.' : e.message });
      }
    }
  }
  if (!store) return send(res, 503, { error: updating ? 'Download del manifest in corso…' : (lastError || 'Manifest non disponibile') });

  await warmFor(parts[0]); // le pagine lente aspettano gli indici pronti, senza fermare le altre
  switch (parts[0]) {
    case 'tables': return send(res, 200, store.tables());
    case 'search': return send(res, 200, store.search(q));
    case 'facets': return send(res, 200, store.facets(q));
    case 'lookup': return send(res, 200, store.lookup(parts[1]));
    case 'sections': return send(res, 200, store.sections());
    case 'today': return send(res, 200, await publicToday(store));
    case 'notizie': return send(res, 200, await news());
    case 'eventi': return send(res, 200, eventsPage(store));
    // Rotazioni: incursioni e segrete delle prossime settimane con quello che danno, più le attività di adesso lette dal sito.
    case 'rotazioni': {
      const t = await publicToday(store), names = new Set([...t.raids, ...t.rotation.flatMap(w => [...w.raids, ...w.dungeons])].map(a => a.name));
      await refreshShops(store);
      const { offer, demo } = publicShops(store, { demo: !!config.demoProfile && isLocal(req) });
      return send(res, 200, { resets: t.resets, raids: t.raids, rotation: t.rotation, offer, demo, error: t.error,
        loot: Object.fromEntries([...names].map(n => [n, activityLoot(store, n).filter(i => !i.sunset).map(({ id, name, icon, type, itemType, tier }) => ({ id, name, icon, type, itemType, tier }))])) });
    }
    // Negozi per tutti (shops.js). Lo stato del collegamento lo vede solo il proprietario.
    case 'negozi': {
      const session = sessionOf(req), owner = config.loginEnabled && isOwner(session, canEditMaps(req));
      if (req.method === 'POST' && parts[1] === 'scollega') {
        let origin = '';
        try { origin = new URL(req.headers.origin).host; } catch { /* assente */ }
        if (!owner || origin !== req.headers.host) return send(res, 403, { error: 'Solo il proprietario del sito può scollegare i negozi' });
        unlinkShops();
      }
      await refreshShops(store);
      const { offer, ...data } = publicShops(store, { owner, demo: !!config.demoProfile && isLocal(req) });
      return send(res, 200, q.tutti ? { ...data, places: vendorList(store) } : { ...data, stock: undefined });
    }
    case 'maps': {
      if (!parts[1]) return send(res, 200, mapList(store));
      if (parts[2] === 'points' && req.method === 'POST') {
        let origin = '';
        try { origin = new URL(req.headers.origin).host; } catch { /* assente */ }
        if (!canEditMaps(req) || origin !== req.headers.host) return send(res, 403, { error: 'I punti si modificano solo dal computer dove gira il sito' });
        try { return send(res, 200, savePoint(store, parts[1], await readJson(req))); } catch (e) {
          if (!e.status) throw e;
          return send(res, e.status, { error: e.message });
        }
      }
      if (parts[2] === 'points') {
        const raw = canEditMaps(req) && rawPoints(parts[1]);
        return raw ? send(res, 200, raw) : send(res, 404, { error: 'Mappa sconosciuta' });
      }
      const map = mapData(store, parts[1], canEditMaps(req));
      return map ? send(res, 200, map) : send(res, 404, { error: 'Mappa sconosciuta' });
    }
    case 'cosmetics': return send(res, 200, cosmetics(store));
    case 'challenges': return send(res, 200, challengePool(store));
    case 'keywords': return send(res, 200, store.keywords());
    // Builder: sottoclassi ed esotiche di una classe (0 Titano, 1 Cacciatore, 2 Stregone).
    case 'loadout-looks': return send(res, 200, loadoutLooks(store));
    case 'builder': {
      const cls = Number(q.cls);
      if (![0, 1, 2].includes(cls)) return send(res, 400, { error: 'Classe non valida' });
      const list = (p) => store.search({ ...p, dedupe: 1, limit: 500, sort: 'name' }).rows;
      const exoticArmor = list({ sec: 'armature', tier: 6, cls });
      return send(res, 200, {
        subclasses: list({ sec: 'sottoclassi', secTab: 'sottoclassi', cls }),
        exoticArmor: exoticArmor.map(e => ({ ...e, slot: slotOf(store, e.id), effect: exoticEffect(store, e.id) })),
        sets: armorSets(store), spirits: spirits(store, exoticArmor),
        exoticWeapons: list({ sec: 'armi', tier: 6 }).map(e => ({ ...e, slot: slotOf(store, e.id), ...weaponInfo(store, e.id), effect: exoticEffect(store, e.id) })),
        mods: armorMods(store), tuning: tuning(store), artifacts: artifacts(store).map(A => ({ ...A, tiers: A.tiers.map(t => ({ ...t, perks: t.perks.map(p => ({ ...p, marks: store.keywordsFor(p.hash, true).filter(k => k.marked) })) })) })),
      });
    }
    case 'rolls': return send(res, 200, rollsFor(store, Number(parts[1]) || 0) || { combos: [] });
    case 'builder-weapon': {
      const data = builderWeapon(store, parts[1]);
      return data ? send(res, 200, data) : send(res, 404, { error: 'Arma non trovata' });
    }
    // Ruolo delle armi possedute (?ids=a,b,c), per la creazione guidata.
    case 'weapon-info': return send(res, 200, Object.fromEntries(String(q.ids || '').split(',').filter(id => /^\d+$/.test(id)).slice(0, 200).map(id => [id, weaponInfo(store, id)])));
    // Una build condivisa con DIM, tradotta: api/dim/<codice>.
    case 'dim': try { return send(res, 200, await dimBuild(store, parts[1])); } catch (e) { if (!e.status) throw e; return send(res, e.status, { error: e.message }); }
    case 'creators': return send(res, 200, await creatorBuilds(store)); // build dei creator: uscite nuove e rotazione settimanale
    case 'usage': return send(res, 200, usage(store)); // armi più usate in incursioni e segrete, dai resoconti pubblici
    case 'perk-info': return send(res, 200, perkTexts(store, String(q.ids || '').split(',').filter(id => /^\d+$/.test(id)).slice(0, 200)));
    // Attività precise per la creazione guidata: senza hash l'elenco, con l'hash scudi e campioni di ogni difficoltà.
    case 'brief': {
      if (!parts[1]) return send(res, 200, briefList(store));
      const data = activityBrief(store, parts[1]);
      return data ? send(res, 200, data) : send(res, 404, { error: 'Attività non trovata' });
    }
    // Parole chiave di più oggetti insieme (?ids=a,b,c), per le sinergie del builder.
    case 'kwfor': return send(res, 200, Object.fromEntries(String(q.ids || '').split(',').filter(Boolean).slice(0, 80).map(id => [id, store.keywordsFor(id, true)])));
    case 'keyword': {
      const data = store.keyword(parts[1]);
      return data ? send(res, 200, data) : send(res, 404, { error: 'Parola chiave sconosciuta' });
    }
    case 'section': {
      // Con "mio" (chi ha fatto l'accesso) l'elenco dice anche quanto è sbloccato, e "mostra" (ok, no) lo filtra.
      let mine = null;
      if (q.mio && OWNABLE.includes(parts[1])) {
        const session = sessionOf(req);
        const raw = session || (config.demoProfile && isLocal(req)) ? await rawCollection(session).catch(() => null) : null;
        if (raw) mine = ownedFilter(store, raw, parts[1]);
      }
      const data = store.section(parts[1], q, mine);
      return data ? send(res, 200, data) : send(res, 404, { error: 'Sezione sconosciuta' });
    }
    case 'node': {
      const data = store.node(parts[1]);
      return data ? send(res, 200, data) : send(res, 404, { error: 'Nodo non trovato' });
    }
    // A Collezioni node with progress and art; with the player's unlocks when signed in (or the local demo).
    case 'collezione': {
      const session = sessionOf(req);
      const demo = !session && !!config.demoProfile && isLocal(req);
      const raw = session || demo ? await rawCollection(session).catch(() => null) : null;
      const data = collectionNode(store, parts[1], unlockedSet(raw));
      return data ? send(res, 200, data) : send(res, 404, { error: 'Nodo non trovato' });
    }
    // A lore book with the text of every chapter, for the library reader (one request instead of two per chapter).
    case 'lore': {
      const book = store.node(parts[1]);
      if (!book) return send(res, 404, { error: 'Libro non trovato' });
      const { chapterItems } = loreIndex(store);
      const chapters = chaptersOf(store, book).map(c => ({ ...c, items: chapterItems.get(String(c.hash)) || [] }));
      const shelf = book.crumbs?.at(-1) || null;
      const cover = store.getDef('DestinyPresentationNodeDefinition', book.hash)?.displayProperties?.iconSequences?.[1]?.frames?.[0] || null;
      return send(res, 200, { hash: book.hash, name: book.name, icon: book.icon, cover, description: book.description, shelf, chapters });
    }
    // Chapters of the library that name this item, for its page.
    case 'lorefor': return send(res, 200, loreMentions(store, parts[1]));
    // L'Archivio: books and item lore, each with its release.
    case 'lorearchivio': return send(res, 200, loreArchive(store));
    // La storia di Destiny: eras and events, each with the lore that tells it.
    case 'lorestoria': return send(res, 200, loreTimeline(store));
    // One lore entry (book chapter or item lore), with its book, release, categories and neighbours.
    case 'lorevoce': {
      const entry = loreEntry(store, parts[1]);
      if (!entry) return send(res, 404, { error: 'Voce non trovata' });
      const C = loreCategories(store), ids = C.byEntry.get(entry.lore) || [];
      const { chapterItems } = loreIndex(store);
      const record = entry.book ? loreArchive(store).books.find(b => b.hash === entry.book.hash)?.chapters[entry.n - 1]?.record : null;
      return send(res, 200, { ...entry, categories: C.list.filter(c => ids.includes(c.id)), items: record ? chapterItems.get(String(record)) || [] : [] });
    }
    // One triumph for its page, with the player's progress when signed in.
    case 'trionfo': {
      const session = sessionOf(req);
      const raw = session ? await rawProfile(session).catch(() => null) : null;
      const page = triumphPage(store, parts[1], raw, !!session);
      return page ? send(res, 200, page) : send(res, 404, { error: 'Trionfo non trovato' });
    }
    // Every activity grouped by mode, for the activities landing.
    // ?q= searches every activity; /<mode> is one mode with all its activities.
    case 'attivita-hub': {
      if (q.q != null) return send(res, 200, activitySearch(store, String(q.q)));
      if (!parts[1]) return send(res, 200, activityHub(store));
      const mode = activityMode(store, parts[1]);
      return mode ? send(res, 200, mode) : send(res, 404, { error: 'Modalità non trovata' });
    }
    // This week's activities: public raid rotation, plus the Nightfall and featured activities when signed in (or the local demo).
    case 'attivita-settimana': {
      const session = sessionOf(req), demo = !session && !!config.demoProfile && isLocal(req);
      const pub = await publicToday(store).catch(() => null);
      let mine = null;
      if (session || demo) mine = await rawProfile(session).then(raw => personalToday(store, session, raw)).catch(() => null);
      return send(res, 200, activityWeek(store, pub, mine));
    }
    // One activity for its page: difficulties, challenges, loot and its triumphs.
    case 'attivita': {
      const page = activityPage(store, parts[1]);
      return page ? send(res, 200, page) : send(res, 404, { error: 'Attività non trovata' });
    }
    // The triumph section: its landing (no hash) or one category or title, with art and the player's progress.
    case 'trionfi': {
      const session = sessionOf(req);
      const raw = session ? await rawProfile(session).catch(() => null) : null;
      if (!parts[1]) {
        if (raw) return send(res, 200, triumphHome(store, raw, true));
        return send(res, 200, store._triumphHome ??= triumphHome(store, null, false));
      }
      const page = triumphNode(store, parts[1], raw, !!session);
      return page ? send(res, 200, page) : send(res, 404, { error: 'Categoria non trovata' });
    }
    // Categorie: people, factions and places, and every entry that names one.
    case 'lorecategorie': return send(res, 200, loreCategories(store).list);
    case 'lorecategoria': {
      const C = loreCategories(store), cat = C.list.find(c => c.id === parts[1]);
      return cat ? send(res, 200, { ...cat, entries: C.byCat.get(cat.id) }) : send(res, 404, { error: 'Categoria non trovata' });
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
      return loginRedirect(req, res);
    }
    // Accesso del sito per i negozi: separato da quello delle persone. Chi non è il proprietario viene respinto al ritorno da Bungie.
    if (url.pathname === '/auth/negozi') {
      if (!config.loginEnabled || (!config.siteOwner && !canEditMaps(req))) return send(res, 403, { error: 'I negozi si collegano dal computer del sito, oppure impostando SITE_OWNER' });
      return loginRedirect(req, res, '', true);
    }
    if (url.pathname === '/auth/callback') return await loginCallback(req, res, url, (s) => { const e = linkShops(s, canEditMaps(req)); if (!e) refreshShops(store); return e; });
    if (isRemotePath(url.pathname)) return await remote(req, res, url, callRemote);
    if (url.pathname.startsWith('/api/')) await api(req, res, url);
    else if (url.pathname.startsWith('/maps/')) serveMap(res, url.pathname);
    else if (url.pathname.startsWith('/direttore/')) serveDirector(res, url.pathname);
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

ensureMcpKey();
setInterval(() => { cleanSessions(); cleanGrants(); }, 3600e3).unref();
setInterval(cleanRemote, 60e3).unref();
setInterval(() => refreshShops(store), 60e3).unref(); // legge solo dopo un reset, o ogni sei ore
const sessionStorage = checkStorage();

// Descrizioni della community (Clarity): all'avvio e poi insieme ai controlli del manifest.
// I nomi inglesi vengono prima: servono al Compendium. Se Bungie non risponde si riprova dopo dieci minuti.
const extras = async () => {
  if (!await updateEnglish()) setTimeout(updateEnglish, 600e3).unref();
  await updateClarity();
  await updateCompendium();
};
extras();
setInterval(extras, config.checkIntervalHours * 3600e3);

// Usa subito i dati già scaricati, poi controlla se c'è una versione nuova.
const existing = readPointer();
if (existing && fs.existsSync(existing.world) && fs.existsSync(existing.catalog)) {
  store = new Store(existing);
  console.log(`Manifest locale: ${existing.version}`);
  warmStore(store);
}
// Senza dati il sito non serve a niente: se il primo scaricamento non riesce si riprova ogni minuto.
const firstUpdate = () => update().catch(() => { if (!store) setTimeout(firstUpdate, 60e3); });
firstUpdate();
// Roll consigliati: servono i nomi dei perk, quindi dopo il manifest.
const refreshRolls = async () => {
  if (!store) return setTimeout(refreshRolls, 20e3).unref();
  await warmFor('collezione'); // dopo gli indici delle pagine: insieme occuperebbero troppa memoria
  const s = store;
  try { await updateRolls(s, s.meta().version); await warmRolls(s); } catch (e) { console.log(`Roll consigliati: ${e.message}`); } // manifest cambiato nel frattempo: al prossimo giro
};
refreshRolls();
setInterval(refreshRolls, config.checkIntervalHours * 3600e3).unref();
setInterval(() => update().catch(() => {}), config.checkIntervalHours * 3600e3);
