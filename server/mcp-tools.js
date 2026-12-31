// Strumenti per Claude (server MCP): definizioni ed esecuzione. Tutti di sola lettura.
// Li usa server/mcp.js (l'elenco) e il sito (l'esecuzione, /api/mcp/call), dove stanno manifest e sessione Bungie.
import { gradeWhy } from '../public/roll-grade.js';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { config } from './config.js';
import { sessionOfAccount } from './auth.js';
import { rawProfile, buildPlayer, ARMOR_STATS, BUCKETS } from './player.js';
import { publicToday, personalToday } from './today.js';
import { attachClarity } from './clarity.js';
import { attachCompendium } from './compendium.js';
import { englishItems, englishName } from './english.js';
import { mapList, mapData, foundOf } from './maps.js';
import { SECTIONS } from './sections.js';
import { armorMods, artifacts, builderWeapon, weaponInfo } from './builder.js';
import { USES, NEEDS, THREATS, SOURCE, needsFor, goals as startGoals, reviewBuild, artFits } from '../public/build-rules.js';
import { hold, sceneOf, rolesWhen } from '../public/keyword-marks.js';

const ITEM = 'DestinyInventoryItemDefinition', ACTIVITY = 'DestinyActivityDefinition';
const RECORD = 'DestinyRecordDefinition', NODE = 'DestinyPresentationNodeDefinition';
const TABLES = { oggetto: ITEM, attivita: ACTIVITY, trionfo: RECORD };
const CLASSES = { titano: 0, cacciatore: 1, stregone: 2 };
const CLASS_NAMES = ['Titano', 'Cacciatore', 'Stregone', 'qualsiasi'];
const STAT_NAMES = ['Armi', 'Salute', 'Classe', 'Granata', 'Super', 'Corpo a corpo'];
const SLOTS = { cinetica: 'kinetic', energetica: 'energy', pesante: 'power', casco: 'helmet', guanti: 'arms', busto: 'chest', gambe: 'legs', classe: 'classItem' };
const SLOT_NAMES = Object.fromEntries(Object.entries(SLOTS).map(([k, v]) => [v, k]));
const MAX_TEXT = 60000;

export const INSTRUCTIONS = `BlueGhost è un sito su Destiny 2: con questi strumenti sei lo Spettro del Guardiano che ti parla.
- Rispondi nella lingua della persona. Nomi e descrizioni sono in italiano; "cerca", "scheda" e "crea_build" capiscono anche i nomi inglesi, utili per le build trovate online.
- Parti dai dati degli strumenti, non dalla memoria: perk, numeri e rotazioni di Destiny cambiano spesso. Se un dato manca, dillo.
- Per consigliare una build parti dalla domanda, non dalla risposta: per quale attività e quale ruolo serve, quali meccaniche e nemici, si può cambiare equipaggiamento? Se non lo sai, chiedilo.
- Poi guarda cosa possiede davvero la persona (personaggi, inventario) e scegli gli strumenti che rispondono: prima quelli forti da soli, poi il resto. Le sinergie vengono dopo: due pezzi che parlano della stessa cosa non bastano, conta cosa si noterà in gioco e cosa si rinuncia ad avere in quel posto.
- Per un incontro con un boss proponi due versioni, una per le meccaniche e una per i danni, con la stessa sottoclasse.
- Infine usa "crea_build" con "momento" ed "esigenze", leggi "controllo", correggi quello che segnala e dai il link. Se la persona torna dopo una sconfitta, cambia il pezzo che è mancato, non tutta la build.
- Questi strumenti leggono soltanto. Per spostare o equipaggiare oggetti la persona apre il link del builder e conferma lì.
- Gli effetti con fonte "Clarity" o "Compendium" vengono dalla community, in inglese: se li usi, cita la fonte.
- "profilo_di_prova": true vuol dire dati finti: avvisa la persona.`;

const text = (description) => ({ type: 'string', description });
const pick = (values, description) => ({ type: 'string', enum: values, description });
const count = (description, max) => ({ type: 'integer', minimum: 1, maximum: max, description });
const tool = (name, title, description, properties, run, required = []) => ({
  name, title, description, run,
  inputSchema: { type: 'object', properties, required, additionalProperties: false },
  annotations: { title, readOnlyHint: true, openWorldHint: false },
});

// ---------- aiuti ----------

const fail = (msg) => Object.assign(new Error(msg), { user: true });
const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[’‘`]/g, "'").trim();
const siteUrl = (hash) => `${config.publicUrl}/${hash}`;
const link = (tbl, id) => siteUrl(`#/d/${tbl}/${id}`);
// Toglie le chiavi vuote: meno testo da leggere per Claude.
const compact = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null && v !== undefined && v !== '' && v !== false && !(Array.isArray(v) && !v.length)));
const goals = (list) => (list || []).map(o => `${o.label || 'Obiettivo'}: ${o.progress}/${o.total}${o.complete ? ' (fatto)' : ''}`);

const find = (store, q, { sezione, tabella, limit = 20 } = {}) => store.search({ q, sec: sezione, tbl: TABLES[tabella], dedupe: 1, limit });
const row = (r) => compact({ id: r.id, nome: r.name, nome_inglese: englishName(r.tbl, r.id), tipo: r.type_name, rarita: r.tier_name, categoria: r.tbl === ITEM ? null : r.tbl.replace(/^Destiny|Definition$/g, ''), classe: r.class_type < 3 && r.item_type === 2 ? CLASS_NAMES[r.class_type] : null });

// Effetto di un perk: i numeri della community se ci sono, più la descrizione del gioco.
const ELEMENTS = { arc: 'Arc', solar: 'Solar', void: 'Void', stasis: 'Stasis', strand: 'Strand' };
const clarityText = (blocks) => (blocks || []).map(line => line.map(p => p.text || ELEMENTS[p.cls?.[0]] || '').join(' ')
  .replace(/\s+/g, ' ').replace(/\b(Arc|Solar|Void|Stasis|Strand) \1\b/g, '$1').trim()).filter(Boolean).join('\n');
function effects(p) {
  const c = clarityText(p.clarity), d = (p.compendium || []).map(e => e.text).join('\n');
  return compact({ descrizione: p.description, effetto_reale: c || d, fonte: c ? 'Clarity' : d ? 'Compendium' : null });
}

// ---------- profilo ----------

// Chi sta parlando. Online è sempre la sessione del permesso (who), mai altro. Sul proprio computer è l'account collegato dalla pagina "Claude come Spettro", oppure (solo sviluppo) il profilo di prova.
async function player(store, who) {
  if (who) {
    const raw = await rawProfile(who);
    return { session: who, raw, demo: false, ...buildPlayer(store, raw) };
  }
  const { account } = mcpConfig();
  const session = account ? sessionOfAccount(account) : null;
  if (!session && !config.demoProfile) {
    throw fail(account
      ? `Per i dati personali serve l'accesso: la sessione è scaduta. La persona deve aprire ${siteUrl('#/me')} e accedere con Bungie.`
      : `Nessun account collegato. La persona deve aprire ${siteUrl('#/claude')}, accedere con Bungie e premere "Collega il mio account".`);
  }
  const raw = await rawProfile(session);
  return { session, raw, demo: !session, ...buildPlayer(store, raw) };
}
// Per gli strumenti che servono anche senza account.
const playerOrNull = (store, who) => player(store, who).catch(() => null);

function characterOf(p, classe) {
  if (!classe) return p.characters[0];
  const c = p.characters.find(x => x.classType === CLASSES[classe]);
  if (!c) throw fail(`Nessun personaggio ${classe} su questo account.`);
  return c;
}
const owned = (it) => compact({
  voto_roll: it.grade && { voto: it.grade.g, perche: gradeWhy(it.grade) },
  nome: it.name, tipo: it.type, rarita: it.tier, slot: SLOT_NAMES[it.slot], elemento: it.element, potere: it.power,
  perk: it.perks?.map(x => x.name), capolavoro: it.masterwork, creata: it.crafted, set: it.set?.name,
  statistiche_base: it.base ? Object.fromEntries(STAT_NAMES.map((n, i) => [n, it.base[i]]).filter(([, v]) => v)) : null,
});
const pursuit = (x) => compact({ nome: x.name, obiettivi: goals(x.objectives), scade: x.expires });

// Stato di un trionfo: bit 4 = obiettivi non completati, bit 1 = già riscattato.
function recordState(raw, hash) {
  const h = String(hash);
  const found = [raw?.profileRecords?.data?.records?.[h], ...Object.values(raw?.characterRecords?.data || {}).map(c => c.records?.[h])].filter(Boolean);
  // I trionfi di personaggio hanno uno stato per ognuno: conta quello più avanti.
  const best = found.find(r => r.state !== undefined && !(r.state & 4)) || found[0];
  return best ? { done: best.state !== undefined ? !(best.state & 4) : null, objectives: best.objectives || best.intervalObjectives || [] } : null;
}
function recordInfo(store, raw, hash) {
  const def = store.getDef(RECORD, hash);
  if (!def) return null;
  const state = recordState(raw, hash), info = store.record(def);
  const mine = new Map((state?.objectives || []).map(o => [String(o.objectiveHash >>> 0), o]));
  return compact({
    nome: def.displayProperties?.name, descrizione: def.displayProperties?.description,
    completato: state?.done === true ? 'sì' : state?.done === false ? 'no' : null,
    obiettivi: info.objectives.map(o => { const m = mine.get(o.hash); return `${o.text || 'Obiettivo'}: ${m ? `${m.progress ?? 0}/` : ''}${o.value}`; }),
    ricompense: info.rewards.map(r => r.name), titolo: info.title, punti: info.score || null,
  });
}

const titleCache = new WeakMap(); // i titoli cambiano solo con il manifest
function titles(store) {
  if (!titleCache.has(store)) {
    const root = store.roots().activeSealsRootNodeHash;
    titleCache.set(store, (store.node(root)?.nodes || []).map(n => {
      const d = store.node(n.hash);
      return { hash: n.hash, name: n.name, title: d?.title || n.name, records: d?.records || [] };
    }));
  }
  return titleCache.get(store);
}

// ---------- schede ----------

function itemCard(store, id) {
  const def = store.getDef(ITEM, id), it = attachCompendium(attachClarity(store.item(id)));
  const kind = def.itemType;
  // Shader, decori e mod valgono per tutte le armi: qui farebbero solo confusione.
  const sockets = it.sockets.flatMap(c => c.sockets.map(s => ({ ...s, category: c.category })))
    .filter(s => !s.roll && s.plugs.some(p => p.type && !/^(Shader|Decoro|Modifica|Mod )/.test(p.type) && !p.tiered));
  return compact({
    id: String(id), nome: def.displayProperties?.name, nome_inglese: englishName(ITEM, id), tipo: def.itemTypeDisplayName, rarita: def.inventory?.tierTypeName,
    descrizione: def.displayProperties?.description || def.flavorText, elemento: it.damageType?.name, contro_campioni: it.breakerType?.name,
    classe: kind === 2 && def.classType < 3 ? CLASS_NAMES[def.classType] : null,
    ...effects({ clarity: it.clarity, compendium: it.compendium, description: '' }),
    statistiche: kind === 3 ? Object.fromEntries(it.stats.map(s => [s.name, s.value])) : null,
    perk: sockets.map(s => compact({
      gruppo: s.category, colonna_casuale: s.randomized, scelte: s.count > 1 ? s.count : null,
      opzioni: s.plugs.filter(p => !p.tiered).map(p => compact({ nome: p.name, tipo: p.type, ...effects(p), slot_frammenti: p.cap, non_ottenibile_ora: p.canRoll === false })),
    })),
    perk_intrinseci: sockets.length ? null : it.perks.map(p => compact({ nome: p.name, descrizione: p.description })),
    set: it.set ? { nome: it.set.name, bonus: it.set.perks.map(p => `${p.count} pezzi: ${p.name}. ${p.description}`), dettagli_community: it.set.compendium?.map(c => c.text) } : null,
    parole_chiave: it.keywords.map(k => `${k.label} (${rolesWhen(k).map(x => `${x.roles.join(', ')}${x.when ? `; ${x.when}` : ''}`).join(' | ')}${k.possible ? `; solo con il perk ${k.via.slice(0, 4).join(', ')}` : ''})`),
    come_si_ottiene: it.collectible?.source, stagione: it.season?.name, link: link(ITEM, id),
  });
}

function activityCard(store, id) {
  const def = store.getDef(ACTIVITY, id), a = store.activity(def);
  return compact({
    id: String(id), nome: def.displayProperties?.name, nome_inglese: englishName(ACTIVITY, id), descrizione: def.displayProperties?.description, tipo: a.type?.name,
    destinazione: a.destination?.name, luogo: a.place?.name, potere: def.activityLightLevel || null, giocatori: def.matchmaking?.maxParty || null,
    ricompense: a.rewards.map(r => r.name), modificatori: a.modifiers.map(m => `${m.name}: ${m.description || ''}`), link: link(ACTIVITY, id),
  });
}

// ---------- builder ----------

const USE_NAMES = { l: 'ovunque', i: 'incontro', d: 'danni_al_boss', g: 'granate', p: 'corpo_a_corpo' };
const NEED_NAMES = { o: 'molti_nemici', s: 'sopravvivenza', e: 'nemici_potenti', h: 'molti_colpi', m: 'munizioni_pesanti', b: 'equipaggiamento_bloccato', c: 'super_da_danni' };
const THREAT_NAMES = { v: 'vuoto', l: 'solare', a: 'arco', g: 'stasi', t: 'telascura', f: 'da_lontano', n: 'da_vicino' };
const oneOf = (values) => ({ type: 'array', maxItems: values.length, items: { type: 'string', enum: values } });

const ofSubclass = (item) => item.sockets.flatMap(c => c.sockets).filter(s => s.plugs.length > 1 || s.limit === 'cap');

function buildLink(store, a) {
  const cls = CLASSES[a.classe], notes = [];
  const byName = (list, q, label) => {
    const n = norm(q), en = new Set(englishItems(q).map(h => norm(store.entry(ITEM, h)?.name)));
    const hit = list.find(x => norm(x.name) === n) || list.find(x => en.has(norm(x.name))) || list.find(x => norm(x.name).includes(n));
    if (!hit) notes.push(`Non trovo "${q}" (${label}): controlla il nome con "cerca" o "scheda".`);
    return hit;
  };
  const exotics = (sec, extra) => store.search({ sec, tier: 6, ...extra, dedupe: 1, limit: 500 }).rows;
  const q = new URLSearchParams({ c: cls });
  const chosen = {};
  const subs = store.search({ sec: 'sottoclassi', secTab: 'sottoclassi', cls, dedupe: 1, limit: 50 }).rows;
  // La sottoclasse si può dire per nome o per elemento (hudDamageType nel manifest).
  const elem = [[/^arc/, 2], [/^sol/, 3], [/^(vuoto|void)/, 4], [/^stasi/, 6], [/^(tela|strand)/, 7], [/^pris/, 1]].find(([re]) => re.test(norm(a.sottoclasse)))?.[1];
  const sub = a.sottoclasse ? subs.find(s => norm(s.name) === norm(a.sottoclasse))
    || (elem && subs.find(s => store.getDef(ITEM, s.id)?.talentGrid?.hudDamageType === elem)) || byName(subs, a.sottoclasse, 'sottoclasse') : null;
  if (sub) {
    q.set('s', sub.id);
    chosen.sottoclasse = sub.name;
    const sockets = ofSubclass(store.item(sub.id));
    const all = sockets.flatMap(s => s.plugs.map(p => ({ ...p, s })));
    const sel = new Map();
    // Gli aspetti prima dei frammenti: sono loro a dare gli slot.
    const wanted = (a.scelte || []).map(n => byName(all, n, 'scelta di sottoclasse')).filter(Boolean).sort((x, y) => (x.s.limit === 'cap') - (y.s.limit === 'cap'));
    const cap = wanted.reduce((n, p) => n + (p.cap || 0), 0);
    for (const p of wanted) {
      const list = sel.get(p.s) || [], max = p.s.limit === 'cap' ? Math.min(p.s.count, cap) : p.s.count;
      if (list.some(x => x.hash === p.hash)) continue;
      if (list.length >= max) { notes.push(`${p.name}: non c'è posto (${max} al massimo${p.s.limit === 'cap' ? ', dagli aspetti scelti' : ''}).`); continue; }
      sel.set(p.s, [...list, p]);
    }
    if (sel.size) {
      // Gli altri socket restano ai valori di partenza: senza, il builder li lascerebbe vuoti.
      for (const s of sockets) if (!sel.has(s) && s.initial) sel.set(s, [s.plugs.find(p => p.hash === s.initial)]);
      q.set('p', [...sel].map(([s, l]) => `${s.index}:${l.map(p => p.hash).join('.')}`).join(','));
      chosen.scelte = [...sel.values()].flat().map(p => p.name);
      chosen.plugs = [...sel.values()].flat();
    }
  } else if (a.scelte?.length) notes.push('Le scelte di sottoclasse servono insieme alla sottoclasse.');
  const x = a.armatura_esotica && byName(exotics('armature', { cls }), a.armatura_esotica, 'armatura esotica');
  const w = a.arma_esotica && byName(exotics('armi'), a.arma_esotica, 'arma esotica');
  if (x) { q.set('x', x.id); chosen.armatura_esotica = x.name; }
  if (w) { q.set('w', w.id); chosen.arma_esotica = w.name; }
  // Altre armi: una per slot, con i perk cercati nelle sue colonne.
  const taken = new Set(w ? [builderWeapon(store, w.id)?.slot] : []), guns = [];
  for (const { nome, perk = [] } of a.armi || []) {
    const hit = byName(store.search({ sec: 'armi', q: nome, dedupe: 1, limit: 50 }).rows, nome, 'arma'), g = hit && builderWeapon(store, hit.id);
    if (!g) continue;
    if (g.tier_type === 6) { notes.push(`${g.name} è esotica: usa "arma_esotica".`); continue; }
    if (taken.has(g.slot)) { notes.push(`${g.name}: lo slot è già occupato da un'altra arma della build.`); continue; }
    taken.add(g.slot);
    const sel = new Map();
    for (const n of perk) {
      const p = byName(g.columns.flatMap(c => c.plugs.map(x => ({ ...x, i: c.i }))).filter(x => !sel.has(x.i)), n, `perk di ${g.name}`);
      if (p) sel.set(p.i, p);
    }
    guns.push({ id: g.id, nome: g.name, perk: [...sel.values()], info: g });
  }
  if (guns.length) {
    q.set('g', guns.map(g => [g.id, g.perk.map(p => p.hash).join('.')].filter(Boolean).join(':')).join(','));
    chosen.armi = guns.map(g => compact({ nome: g.nome, perk: g.perk.map(p => p.name) }));
  }
  // Mod da combattimento: il nome dice già su che pezzo vanno. Al massimo tre e 10 punti di energia per pezzo.
  const picked = {};
  if (a.mod?.length) {
    const cat = armorMods(store), all = Object.entries(cat).flatMap(([slot, l]) => l.map(m => ({ ...m, slot })));
    const sel = Object.fromEntries(Object.keys(cat).map(s => [s, []]));
    for (const n of a.mod) {
      const m = byName(all, n, 'mod');
      if (!m) continue;
      const list = sel[m.slot], used = list.reduce((t, x) => t + x.cost, 0);
      if (list.length >= 3 || used + m.cost > 10) notes.push(`${m.name}: non ci sta (${list.length} mod e ${used} punti di energia già usati su quel pezzo, massimo 3 mod e 10 punti).`);
      else list.push(m);
    }
    if (Object.values(sel).some(l => l.length)) {
      q.set('d', Object.values(sel).map(l => l.map(m => m.hash).join('.')).join('-'));
      Object.assign(picked, sel);
      chosen.mod = Object.values(sel).flat().map(m => `${m.name} (${m.cost} energia)`);
    }
  }
  const art = [];
  if (a.manufatto?.length || a.nome_manufatto) {
    const all = artifacts(store), perks = (A) => A.tiers.flatMap(t => t.perks.map(p => ({ ...p, grade: t.grade })));
    const same = (n) => new Set([norm(n), ...englishItems(n).map(h => norm(store.entry(ITEM, h)?.name))]);
    const score = (A) => (a.manufatto || []).filter(n => { const names = same(n); return perks(A).some(p => names.has(norm(p.name))); }).length;
    const A = a.nome_manufatto ? byName(all, a.nome_manufatto, 'manufatto') : [...all].sort((x, y) => score(y) - score(x))[0];
    if (A) {
      for (const n of a.manufatto || []) {
        const p = byName(perks(A), n, `caratteristica di ${A.name}`);
        if (!p || art.includes(p)) continue;
        if (!artFits([...art, p].map(x => x.grade))) notes.push(`${p.name}: non c'è posto (grado ${p.grade}; sette posti, due soli per il terzo grado).`);
        else art.push(p);
      }
      q.set('z', A.id);
      if (art.length) q.set('r', art.map(p => p.hash).join('.'));
      chosen.manufatto = { nome: A.name, caratteristiche: art.map(p => p.name) };
    }
  }
  let targets = [];
  if (a.statistiche) {
    const t = targets = STAT_NAMES.map(n => Math.max(0, Math.min(200, Math.round(Number(a.statistiche[n]) || 0))));
    if (t.some(Boolean)) { q.set('t', t.join('.')); chosen.statistiche = Object.fromEntries(STAT_NAMES.map((n, i) => [n, t[i]]).filter(([, v]) => v)); }
  }
  // Momento ed esigenze: dicono al builder come giudicare la build.
  const use = Object.keys(USES).find(k => USE_NAMES[k] === a.momento) || '';
  const needs = use ? needsFor(use).filter(k => (a.esigenze || []).includes(NEED_NAMES[k])).join('') : '';
  const threats = Object.keys(THREATS).filter(k => (a.minacce || []).includes(THREAT_NAMES[k])).join('');
  if (use) { q.set('u', use); chosen.momento = USES[use].label; }
  else if (a.esigenze?.length) notes.push('Le esigenze servono insieme al momento.');
  if (needs) q.set('q', needs);
  if (threats) q.set('v', threats);
  if (use && !a.statistiche) { const g = startGoals(use, needs); targets = g.t; q.set('t', g.t.join('.')); q.set('o', g.order); chosen.statistiche = Object.fromEntries(STAT_NAMES.map((n, i) => [n, g.t[i]]).filter(([, v]) => v)); }
  const parts = [...(chosen.plugs || []), ...(x ? [x] : []), ...(w ? [w] : []), ...guns.flatMap(g => [{ id: g.id, name: g.nome }, ...g.perk]), ...art];
  delete chosen.plugs;
  const scene = sceneOf([...parts.map(p => ({ name: p.name, type: store.entry(ITEM, p.id || p.hash)?.type_name })), ...(w ? [{ name: w.name, ...weaponInfo(store, w.id), type: w.type_name }] : []), ...guns.map(g => ({ ...g.info, name: g.nome, type: store.entry(ITEM, g.id)?.type_name })), ...[...parts, ...Object.values(picked).flat()].map(p => ({ name: p.name, kws: store.keywordsFor(p.id || p.hash) }))]);
  const review = reviewBuild({ use, needs, threats, mods: picked, art, targets,
    weapons: [...(w ? [{ name: w.name, ...weaponInfo(store, w.id) }] : []), ...guns.map(g => ({ ...g.info, exotic: false }))],
    parts: parts.map(p => ({ name: p.name, produces: hold({ kws: store.keywordsFor(p.id || p.hash) }, scene).kws.filter(k => k.roles.includes('genera')).map(k => k.id) })) });
  const check = compact({ esigenze: review.cover.map(c => compact({ esigenza: c.label, coperta: c.ok ? 'sì' : 'no', da: c.by.slice(0, 6), consiglio: c.text })),
    da_cambiare: review.checks.filter(c => c.level === 'bad').map(c => c.text), da_valutare: review.checks.filter(c => c.level === 'tip').map(c => c.text) });
  if (a.nome) q.set('n', String(a.nome).slice(0, 60));
  return compact({ link: siteUrl(`#/b?${q}`), build: { classe: CLASS_NAMES[cls], ...chosen }, avvisi: notes, controllo: Object.keys(check).length ? { ...check, fonte: `Regole riprese da "${SOURCE.title}" di ${SOURCE.author}: opinione di un giocatore esperto, non dati ufficiali.` } : null,
    nota: 'La persona apre il link, controlla la build e dalla pagina può cercare le armature tra le sue ed equipaggiare.' });
}

// ---------- strumenti ----------

const classArg = pick(Object.keys(CLASSES), 'Classe del personaggio. Se manca, l\'ultimo personaggio giocato');

export const TOOLS = [
  tool('cerca', 'Cerca nel database', 'Cerca per nome armi, armature, perk, aspetti, frammenti, attività, trionfi e altro. Per i dettagli usa poi "scheda" con l\'id.', {
    testo: text('Parole contenute nel nome, in italiano o in inglese'),
    sezione: pick(Object.keys(SECTIONS), 'Limita a una sezione del sito'),
    limite: count('Quanti risultati (predefinito 20)', 50),
  }, (store, a) => {
    const r = find(store, a.testo, { sezione: a.sezione, limit: a.limite || 20 });
    return { totale: r.total, risultati: r.rows.map(row) };
  }, ['testo']),

  tool('scheda', 'Scheda completa', 'Dettagli di un oggetto, un perk, una sottoclasse, un\'attività o un trionfo: statistiche, perk per colonna con gli effetti reali, sinergie, come si ottiene.', {
    nome: text('Nome esatto (italiano o inglese), oppure id numerico dato da "cerca"'),
    tipo: pick(Object.keys(TABLES), 'Serve se lo stesso nome vale per cose diverse'),
  }, async (store, a, who) => {
    let id = a.nome.trim(), tbl, others = [];
    if (/^\d+$/.test(id)) {
      tbl = store.lookup(id).map(r => r.tbl).find(t => a.tipo ? t === TABLES[a.tipo] : Object.values(TABLES).includes(t));
    } else {
      const known = find(store, id, { tabella: a.tipo, limit: 12 }).rows.filter(r => Object.values(TABLES).includes(r.tbl));
      // Perk con lo stesso nome: prima quello base, poi quello migliorato.
      const first = known.find(r => r.name === known[0].name && !/migliorat/i.test(r.type_name || '')) || known[0];
      if (first) { ({ id, tbl } = first); others = known.filter(r => r !== first).slice(0, 5).map(row); }
    }
    if (!tbl) throw fail(`Nessuna scheda per "${a.nome}". Prova "cerca" con meno parole.`);
    const card = tbl === ITEM ? itemCard(store, id) : tbl === ACTIVITY ? activityCard(store, id)
      : { ...recordInfo(store, (await playerOrNull(store, who))?.raw, id), link: link(RECORD, id) };
    return others.length ? { ...card, altri_risultati: others } : card;
  }, ['nome']),

  tool('sinergie', 'Sinergie', 'Parole chiave del gioco (Volatile, Scossa, Radiante…): senza argomenti le elenca; con una parola dice cosa la genera e cosa ne approfitta.', {
    parola: text('Nome o id della parola chiave'),
  }, (store, a) => {
    const all = store.keywords();
    if (!a.parola) return all.map(k => ({ id: k.id, nome: k.label, elemento: k.element, oggetti: k.count }));
    const n = norm(a.parola), k = all.find(x => x.id === n || norm(x.label) === n) || all.find(x => norm(x.label).includes(n));
    if (!k) throw fail(`Parola chiave "${a.parola}" sconosciuta. Quelle disponibili: ${all.map(x => x.label).join(', ')}.`);
    const d = store.keyword(k.id), groups = (list) => Object.fromEntries(list.map(g => [g.label, g.rows.map(r => r.prova ? `${r.name}: ${r.prova}${r.condizione ? ` (condizione: ${r.condizione})` : ''}` : r.name)]));
    return { nome: d.label, elemento: d.element, la_generano: groups(d.genera), ne_approfittano: groups(d.sfrutta), link: siteUrl(`#/k/${d.id}`) };
  }),

  tool('oggi', 'Cosa fare oggi', 'Reset, incursioni con la sfida settimanale, Xûr e, con l\'account collegato, attività in evidenza, taglie da consegnare o in scadenza e armi in vendita.', {
    classe: classArg,
  }, async (store, a, who) => {
    let why = '';
    const pub = await publicToday(store), p = await player(store, who).catch(e => { why = e.message; return null; });
    const sale = (i) => compact({ nome: i.name, tipo: i.type, perk: i.perks?.map(x => x.name), costo: i.costs?.map(c => `${c.quantity ?? ''} ${c.name}`.trim()) });
    const out = {
      adesso: new Date().toISOString(), reset_giornaliero: pub.resets.daily, reset_settimanale: pub.resets.weekly,
      incursioni_con_sfida: pub.raids.filter(r => r.featured).map(r => r.name),
      xur: { presente: pub.xur.here, cambia: pub.xur.change, vende: pub.xur.items.map(sale) }, avviso: pub.error,
    };
    if (!p) return compact({ ...out, personale: `Non disponibile. ${why}` });
    const c = characterOf(p, a.classe), t = await personalToday(store, p.session, p.raw, c.id);
    return compact({ ...out, profilo_di_prova: p.demo, personaggio: c.className,
      da_consegnare: t.ready.map(x => x.name), in_scadenza: t.expiring.map(pursuit), quasi_finite: t.almost.map(pursuit),
      attivita: t.activities.map(x => compact({ nome: x.name, tipo: x.type, in_evidenza: x.focused, fatta: x.done, obiettivi: goals(x.objectives), ricompense: x.rewards.map(r => r.name) })),
      in_vendita: t.vendors.map(v => ({ venditore: v.name, armi: v.items.map(sale) })), avviso_venditori: t.vendorsError });
  }),

  tool('personaggi', 'I miei personaggi', 'I personaggi del giocatore con statistiche, sottoclasse, armi e armature addosso e i perk di ognuna.', {
    classe: pick(Object.keys(CLASSES), 'Solo questa classe'),
  }, async (store, a, who) => {
    const p = await player(store, who), list = a.classe ? [characterOf(p, a.classe)] : p.characters;
    return compact({ nome: p.name, profilo_di_prova: p.demo, trionfi: p.triumphs.active, personaggi: list.map(c => compact({
      classe: CLASS_NAMES[c.classType], potere: c.light, titolo: c.title, ultima_volta: c.lastPlayed, ore: Math.round(c.minutesPlayed / 60),
      statistiche: Object.fromEntries(c.stats.map(s => [s.name, s.value])),
      sottoclasse: c.subclass ? { nome: c.subclass.name, scelte: c.subclass.perks?.map(x => x.name) } : null,
      armi: c.weapons.map(owned), armatura: c.armor.map(owned),
    })) });
  }),

  tool('inventario', 'I miei oggetti', 'Cerca tra tutti gli oggetti posseduti (addosso, nello zaino, nel deposito) per nome, perk, tipo, set o elemento. Utile per "ce l\'ho?" e per scegliere il roll migliore.', {
    testo: text('Parole da trovare in nome, perk, tipo, set o elemento (tutte)'),
    slot: pick(Object.keys(SLOTS), 'Solo questo slot'),
    classe: pick(Object.keys(CLASSES), 'Solo armature usabili da questa classe'),
    esotici: { type: 'boolean', description: 'true: solo esotici' },
    limite: count('Quanti oggetti (predefinito 40)', 150), salta: { type: 'integer', minimum: 0, description: 'Quanti saltarne, per vedere i successivi' },
  }, async (store, a, who) => {
    const p = await player(store, who), words = norm(a.testo).split(/\s+/).filter(Boolean);
    const all = [
      ...p.characters.flatMap(c => [
        ...[...c.weapons, ...c.armor, ...c.extras].map(it => [it, `addosso (${CLASS_NAMES[c.classType]})`]),
        ...c.carried.map(it => [it, `zaino (${CLASS_NAMES[c.classType]})`])]),
      ...p.vault.map(it => [it, 'deposito'])];
    const hits = all.filter(([it]) => {
      if (a.slot && it.slot !== SLOTS[a.slot]) return false;
      if (a.esotici && it.tierType !== 6) return false;
      if (a.classe && it.itemType === 2 && it.classType < 3 && it.classType !== CLASSES[a.classe]) return false;
      const hay = norm([it.name, it.type, it.element, it.set?.name, ...(it.perks || []).map(x => x.name)].join(' '));
      return words.every(w => hay.includes(w));
    }).sort((x, y) => (y[0].tierType - x[0].tierType) || ((y[0].power || 0) - (x[0].power || 0)));
    const from = a.salta || 0;
    return compact({ profilo_di_prova: p.demo, totale: hits.length, oggetti: hits.slice(from, from + (a.limite || 40)).map(([it, dove]) => ({ ...owned(it), dove })) });
  }),

  tool('imprese', 'Taglie e missioni', 'Taglie e missioni attive di un personaggio, con il progresso di ogni obiettivo.', { classe: classArg }, async (store, a, who) => {
    const p = await player(store, who), c = characterOf(p, a.classe);
    return compact({ profilo_di_prova: p.demo, personaggio: CLASS_NAMES[c.classType], taglie: c.bounties.map(pursuit), missioni: c.quests.map(pursuit),
      trionfo_seguito: p.triumphs.tracked && { nome: p.triumphs.tracked.name, obiettivi: goals(p.triumphs.tracked.objectives) } });
  }),

  tool('titoli', 'Titoli', 'Titoli (sigilli) attivi: senza argomenti li elenca con quanti trionfi hai fatto; con un nome dice cosa richiede e cosa manca.', {
    nome: text('Nome del titolo o del sigillo'),
  }, async (store, a, who) => {
    const all = titles(store), p = await playerOrNull(store, who);
    const done = (r) => recordState(p?.raw, r.hash)?.done;
    if (!a.nome) return compact({ profilo_di_prova: p?.demo, titoli: all.map(t => {
      const known = t.records.filter(r => done(r) != null);
      return compact({ titolo: t.title, sigillo: t.name !== t.title ? t.name : null, trionfi: t.records.length, fatti: known.length ? known.filter(done).length : null });
    }) });
    const n = norm(a.nome), t = all.find(x => norm(x.title) === n || norm(x.name) === n) || all.find(x => norm(`${x.title} ${x.name}`).includes(n));
    if (!t) throw fail(`Titolo "${a.nome}" non trovato tra quelli attivi: ${all.map(x => x.title).join(', ')}.`);
    return compact({ profilo_di_prova: p?.demo, titolo: t.title, sigillo: t.name, trionfi: t.records.map(r => recordInfo(store, p?.raw, r.hash)), link: siteUrl(`#/n/${t.hash}`) });
  }),

  tool('mappe', 'Mappe e collezionabili', 'Destinazioni con zone, venditori, attività e collezionabili. Con l\'account collegato dice quali collezionabili mancano.', {
    destinazione: text('Nome della destinazione; se manca, elenca le destinazioni'),
  }, async (store, a, who) => {
    const all = mapList(store);
    if (!a.destinazione) return all.map(m => ({ nome: m.name, link: siteUrl(`#/mappe/${m.id}`) }));
    const n = norm(a.destinazione), m = all.find(x => norm(x.name) === n || x.id === n) || all.find(x => norm(x.name).includes(n));
    if (!m) throw fail(`Destinazione sconosciuta. Disponibili: ${all.map(x => x.name).join(', ')}.`);
    const p = await playerOrNull(store, who), found = p && foundOf(p.raw);
    // Un profilo senza collezionabili noti non vuol dire "mancano tutti".
    const known = found && Object.keys(found).length > 0;
    return compact({ nome: m.name, profilo_di_prova: p?.demo, gruppi: mapData(store, m.id, false).groups.map(g => {
      const list = g.id.startsWith('l');
      return list && known
        ? { gruppo: g.label, totale: g.items.length, mancano: g.items.filter(i => !found[i.key]).map(i => i.name) }
        : { gruppo: g.label, totale: g.items.length, voci: g.items.map(i => i.name) };
    }), nota: 'Le posizioni sulla mappa sono messe a mano: qui ci sono solo i nomi.', link: siteUrl(`#/mappe/${m.id}`) });
  }),

  tool('crea_build', 'Crea una build', 'Prepara una build e dà il link al builder di BlueGhost, dove la persona la controlla ed eventualmente la equipaggia. Non cambia niente nel gioco.', {
    classe: pick(Object.keys(CLASSES), 'Classe'),
    sottoclasse: text('Elemento (arco, solare, vuoto, stasi, telascura, prismatico) o nome della sottoclasse'),
    scelte: { type: 'array', items: { type: 'string' }, maxItems: 14, description: 'Nomi di super, granata, corpo a corpo, abilità di classe, movimento, aspetti e frammenti. Indicali sempre: senza, aspetti e frammenti restano vuoti. "scheda" della sottoclasse elenca quelli disponibili e gli slot' },
    armatura_esotica: text('Nome dell\'armatura esotica'), arma_esotica: text('Nome dell\'arma esotica'),
    armi: { type: 'array', maxItems: 3, description: 'Armi non esotiche, una per slot (con un\'esotica al massimo due)', items: { type: 'object', additionalProperties: false, required: ['nome'],
      properties: { nome: text('Nome dell\'arma'), perk: { type: 'array', items: { type: 'string' }, maxItems: 6, description: 'Perk da cercare sull\'arma, uno per colonna' } } } },
    mod: { type: 'array', items: { type: 'string' }, maxItems: 15, description: 'Mod da combattimento delle armature, ripetute se servono più copie: al massimo 3 e 10 punti di energia per pezzo. Quelle da +10 alle statistiche le sceglie il builder' },
    manufatto: { type: 'array', items: { type: 'string' }, maxItems: 7, description: 'Caratteristiche di un solo manufatto: al massimo 7, di cui 2 del terzo grado e 5 tra secondo e terzo. Si attivano solo in gioco' },
    nome_manufatto: text('Nome del manufatto. Se manca, quello che ha più caratteristiche tra quelle indicate'),
    momento: pick(Object.values(USE_NAMES), 'Per cosa serve la build. Indicalo sempre: da qui dipendono il controllo e le statistiche consigliate'),
    esigenze: { ...oneOf(Object.values(NEED_NAMES)), description: 'Cosa chiede l\'attività a questo ruolo' },
    minacce: { ...oneOf(Object.values(THREAT_NAMES)), description: 'Da quali danni difendersi' },
    statistiche: { type: 'object', additionalProperties: false, description: 'Obiettivi da 0 a 200',
      properties: Object.fromEntries(STAT_NAMES.map(n => [n, { type: 'integer', minimum: 0, maximum: 200 }])) },
    nome: text('Nome della build'),
  }, buildLink, ['classe']),
];

// Controllo degli argomenti secondo lo schema: errori chiari, così Claude può correggersi da solo.
function check(schema, value, where = '') {
  const at = where ? `"${where}"` : 'gli argomenti';
  if (schema.type === 'object') {
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw fail(`${at}: serve un oggetto.`);
    for (const k of schema.required || []) if (value[k] === undefined) throw fail(`Manca "${k}".`);
    for (const [k, v] of Object.entries(value)) {
      if (!Object.hasOwn(schema.properties, k)) throw fail(`Argomento sconosciuto "${k}". Validi: ${Object.keys(schema.properties).join(', ') || 'nessuno'}.`);
      check(schema.properties[k], v, k);
    }
  } else if (schema.type === 'array') {
    if (!Array.isArray(value) || value.length > schema.maxItems) throw fail(`${at}: serve una lista di al massimo ${schema.maxItems} voci.`);
    for (const v of value) check(schema.items, v, where);
  } else if (schema.type === 'integer') {
    if (!Number.isInteger(value) || value < (schema.minimum ?? -Infinity) || value > (schema.maximum ?? Infinity)) throw fail(`${at}: serve un numero intero tra ${schema.minimum} e ${schema.maximum ?? 'qualsiasi'}.`);
  } else if (typeof value !== schema.type) throw fail(`${at}: serve ${schema.type === 'boolean' ? 'true o false' : 'un testo'}.`);
  else if (schema.enum && !schema.enum.includes(value)) throw fail(`${at}: valori possibili ${schema.enum.join(', ')}.`);
  else if (schema.type === 'string' && value.length > 200) throw fail(`${at}: testo troppo lungo.`);
}

export async function runTool(store, name, args = {}, who = null) {
  const t = TOOLS.find(x => x.name === name);
  const error = (msg) => ({ content: [{ type: 'text', text: msg }], isError: true });
  if (!t) return error(`Strumento sconosciuto: ${name}`);
  try {
    check(t.inputSchema, args);
    for (const k of t.inputSchema.required) if (typeof args[k] === 'string' && !args[k].trim()) throw fail(`"${k}" è vuoto.`);
    let out = JSON.stringify(await t.run(store, args, who));
    if (out.length > MAX_TEXT) out = `${out.slice(0, MAX_TEXT)}\n[Risposta tagliata: usa un filtro più stretto]`;
    return { content: [{ type: 'text', text: out }] };
  } catch (e) {
    if (!e.user && !e.status) console.error('MCP', name, e);
    return error(e.code === 5 ? 'Le API di Bungie sono in manutenzione: riprova più tardi.' : e.user || e.status ? e.message : 'Errore interno di BlueGhost.');
  }
}

// ---------- collegamento ----------

// data/mcp.json: la chiave con cui server/mcp.js si presenta al sito e l'account scelto dalla persona. Nessun token di Bungie.
const FILE = path.join(config.dataDir, 'mcp.json');
export function mcpConfig() {
  try { return JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch { return { key: null, account: null }; }
}
function saveConfig(c) {
  fs.mkdirSync(config.dataDir, { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify(c, null, 1), { mode: 0o600 });
}
export function ensureMcpKey() {
  const c = mcpConfig();
  if (!c.key) saveConfig({ ...c, key: crypto.randomBytes(32).toString('hex') });
}
export const linkAccount = (account) => saveConfig({ ...mcpConfig(), account });
export function validKey(given) {
  const { key } = mcpConfig(), hash = (s) => crypto.createHash('sha256').update(s).digest();
  return !!key && typeof given === 'string' && crypto.timingSafeEqual(hash(given), hash(key));
}
