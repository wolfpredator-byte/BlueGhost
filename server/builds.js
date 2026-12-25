// Build salvate sull'account: un elenco per ogni account Bungie, cifrato in builds.enc accanto alle sessioni.
// Il profilo di prova le tiene solo in memoria.
import crypto from 'node:crypto';
import { vault, hasSecret } from './vault.js';

const box = vault('builds.enc', 'builds-v1', 'Build', { keep: true });
const MAX = 100;
let loaded = null;
const all = () => loaded ??= new Map(box.read());
const demo = [];

const bad = (msg, status = 400) => Object.assign(new Error(msg), { status });
const text = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

function clean(b) {
  const q = String(b?.q ?? '').replace(/^\?/, ''), name = text(b?.name, 80);
  // Solo i caratteri che il builder mette nei suoi indirizzi.
  if (!name || !q || q.length > 3000 || !/^[\w.%:,=&+*-]+$/.test(q)) throw bad('Build non valida');
  const at = Number(b.at);
  return {
    id: crypto.randomUUID(), name, q, info: text(b.info, 300), at: at > 0 && at <= Date.now() ? at : Date.now(),
    items: (Array.isArray(b.items) ? b.items : []).map(String).filter(x => /^\d{1,20}$/.test(x)).slice(0, 8),
  };
}

export const listBuilds = (session) => session ? all().get(session.membership.membershipId) || [] : demo;

// op: 'save' (una build; con lo stesso nome sostituisce), 'import' (tante, senza sostituire niente), 'delete' (id).
export function changeBuilds(session, body) {
  if (session && !hasSecret) throw bad('Il sito non può ancora salvare le build sull\'account.', 503);
  let list = [...listBuilds(session)], skipped = 0;
  if (body?.op === 'save') {
    const b = clean(body.build);
    list = [b, ...list.filter(x => x.name !== b.name)];
    if (list.length > MAX) throw bad(`Hai già ${MAX} build salvate: eliminane una.`, 409);
  } else if (body?.op === 'import') {
    for (const raw of (Array.isArray(body.builds) ? body.builds : []).slice(0, MAX)) {
      const b = clean(raw);
      if (list.some(x => x.name === b.name && x.q === b.q)) continue;
      if (list.length >= MAX) { skipped++; continue; }
      const names = new Set(list.map(x => x.name)), base = b.name;
      for (let n = 2; names.has(b.name); n++) b.name = `${base} (${n})`;
      list.push(b);
    }
  } else if (body?.op === 'delete') list = list.filter(x => x.id !== body.id);
  else throw bad('Richiesta non valida');

  if (!session) demo.splice(0, demo.length, ...list);
  else {
    const id = session.membership.membershipId, before = all().get(id);
    all().set(id, list);
    if (!box.write([...all()])) { // non dire "salvata" se sul disco non c'è
      if (before) all().set(id, before); else all().delete(id);
      throw bad('Non sono riuscito a salvare: riprova tra poco.', 500);
    }
  }
  return { builds: list, skipped };
}
