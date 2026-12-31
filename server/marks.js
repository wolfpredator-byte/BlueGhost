// La marcatura delle sinergie: per ogni perk e ogni parola chiave, il ruolo e la frase che lo prova.
// Si parte dal testo del gioco, poi si confronta con i dati della community; le correzioni a mano (marks-manual.json) vincono sempre.
// Si calcola dai testi già scaricati alla prima richiesta, quindi segue da sola gli aggiornamenti del manifest e di Clarity.
import fs from 'node:fs';
import { MARKED, readGame, readCommunity, sideOf, needsOf, sayNeed } from '../public/keyword-marks.js';
import { KEYWORDS } from './keywords.js';
import { clarityFor, clarityIdsWith, clarityVersion } from './clarity.js';

const ITEM = 'DestinyInventoryItemDefinition', PERK = 'DestinySandboxPerkDefinition';
const readJson = (name, d) => { try { return JSON.parse(fs.readFileSync(new URL(name, import.meta.url), 'utf8')); } catch { return d; } };
export const MANUAL = readJson('./marks-manual.json', []);
// Dal Compendium si tengono solo i fatti (ruolo, secondi, quantità), mai le frasi: non ha una licenza. Li scrive scripts/fatti-compendium.mjs.
const FACTS = readJson('./compendium-facts.json', {});
// Come cercare i candidati nel catalogo: radici larghe, poi decide il lettore.
const HINT = ['accec', 'scoss', 'rallent', 'innesc', 'incendi', 'penalità', 'amplificazion', 'ionic', 'fulmine', 'bruci', 'radiant', 'ristoro', 'cura', 'curi', 'guarisc', 'pirospirit', 'macchi', 'volatil', 'indebol', 'soppres', 'sopprim', 'invisibil', 'divorament', 'brecc', 'protezion', 'congel', 'frantum', 'cristall', 'armatura di gelo', 'sbrogl', 'sospen', 'sospes', 'recid', 'recis', 'tessutoid', 'maglia intessut', 'sfera di', 'sfere di', 'trascendenz', 'benefici', 'raccoglibil'];
const CLARITY = /\bblind|\bjolt|\bslow|\bignit|debuff|\bamplified|ionic trace|bolt charge|\bscorch|\bradiant|\brestoration|\bcures?\b|firesprite|sunspot|\bvolatile|\bweaken|\bsuppress|\binvisib|\bdevour|void breach|overshield|\bfreez|\bfroze|\bshatter|\bcrystal|frost armor|\bunravel|\bsuspend|\bsever|threadling|woven mail|\borbs?\b|transcend/i;
const GONE = /\beliminata\b/i; // "Caratteristica eliminata": nel gioco non esiste più
const COSMETIC = /skins|shader|ornament|emote|hologram|spawnfx|transmat|tracker|kill_vfx|_glow|empty|masterworks|v300\.plugs|crafting|mementos/;

export const clarityText = (id) => clarityFor(id)?.blocks.map(b => b.map(l => l.text).join('')).filter(Boolean).join('\n') || '';

export function keywordText(store, id, def = store.getDef(ITEM, id)) {
  if (!def) return '';
  const perks = (def.perks || []).map(p => store.getDef(PERK, p.perkHash)).filter(p => p?.isDisplayable).map(p => p.displayProperties?.description);
  return [...new Set([def.displayProperties?.description, ...perks].filter(Boolean))].join('\n');
}

const seconds = (t) => { const l = [...t.matchAll(/(?<![\d.?])(\d+(?:\.\d+)?)[ -]seconds? cooldown/gi)].map(m => Number(m[1])); return new Set(l).size === 1 ? l[0] : null; };
const amount = (role, s) => (role === 'genera' ? s.match(/\bfor (?:up to )?(\d+(?:\.\d+)?) (?:\[[^\]]*\] )?seconds\b/i)?.[1]?.concat(' s') : s.match(/(\d+(?:\.\d+)?%) (?:\[[^\]]*\] )?increased\b/i)?.[1]) || null;
export const factsFrom = (kw, text) => { const l = readCommunity(kw, text); return l.length ? { ruoli: l.map(r => r.ruolo), ricarica_s: seconds(text), quantita: Object.fromEntries(l.map(r => [r.ruolo, amount(r.ruolo, r.prova)])), prova: Object.fromEntries(l.map(r => [r.ruolo, r.prova])) } : null; };

// Che cosa lo fa partire: l'inizio della frase, fino a quello che produce.
function trigger(s) {
  const head = s.match(/^(\p{Lu}[^:.,]{3,40}): /u); if (head) return head[1];
  const m = s.match(/^(.{6,140}?)(?:, | (?=(?:crea|creano|generano?|applica|applicano|infligg\p{L}*|rend\p{L}*|acceca|accecano|scatenano|produce|evocano|consumano|conferi\p{L}+|prepar\p{L}+|ti dona|ti fa|ti forni\p{L}+|forni\p{L}+|aumentano|lo acceca|lo rende)(?!\p{L})))/u);
  return m && /^(?:quando|mentre|dopo|se|sconfigg|dannegg|colpi|i colpi|infligg|attivar|subire|ricaric|raccogl|le |l'|i )/i.test(m[1]) ? m[1].replace(/ (?:lo|che|e)$/, '') : null;
}

// serve: quello che deve esserci nella build (lo controlla il builder). condizione: la stessa cosa a parole, più il momento in cui succede.
/** Una prova presa da un elenco puntato da sola non dice nulla: le rimette davanti la riga che introduce l'elenco. Toglie i due punti rimasti dov'era il tasto. */
function whole(prova, text) {
  if (!prova) return prova;
  if (!prova.startsWith('•')) return prova.replace(/^:\s+/, '');
  const lines = (text || '').replace(/\[[^\]]*\]/g, ' ').split('\n').map(l => l.replace(/\s+/g, ' ').trim()), i = lines.findIndex(l => l.startsWith(prova.slice(0, 24)));
  const head = lines.slice(0, Math.max(0, i)).findLast(l => l && !l.startsWith('•'));
  return `${head?.endsWith(':') ? `${head} ` : ''}${prova.replace(/^•\s*/, '')}`;
}
function conditions(kw, prova, text, fonte, names, nome, ruolo) {
  const serve = needsOf(kw, prova, text, names, nome, ruolo), when = fonte === 'gioco' && prova ? trigger(prova) : null;
  return { condizione: [serve.map(sayNeed).join(' e '), when && !serve.some(n => n.names?.includes(when) || new RegExp(`^(?:mentre|quando) (?:hai )?equipagg\\S* (?:una?|un') ?${sayNeed(n)}$`, 'i').test(when)) && !(serve.length && /^(?:le (?!mosse finali)|gli |i (?!colpi))/i.test(when)) ? when : ''].filter(Boolean).join('; ') || null, serve };
}

const FIGURE = { bruciatura: /scorch/i, innesco: /ignit/i };
/** Marcatura di un perk per una parola: righe con stato confermato o dubbio. */
function judge(kw, id, nome, text, community, facts, names) {
  const game = readGame(kw, text), clar = readCommunity(kw, community), comp = facts?.[kw] || null, out = [];
  const known = new Set([...clar.map(r => r.ruolo), ...(comp?.ruoli || [])]);
  const row = (ruolo, prova, fonte, stato, extra = {}) => out.push({ perk_id: id, nome, parola: kw, ruolo, bersaglio: sideOf(kw), ...conditions(kw, prova, text, fonte, names, nome, ruolo), prova: whole(prova, fonte === 'clarity' ? community : text), fonte, stato,
    ricarica_s: seconds(community) ?? comp?.ricarica_s ?? null, quantita: (clar.find(r => r.ruolo === ruolo) && amount(ruolo, clar.find(r => r.ruolo === ruolo).prova)) ?? comp?.quantita?.[ruolo] ?? null, si_somma: null, ...extra });
  const against = clar.length ? clar.map(r => r.prova).join(' ') : comp ? `(Compendium: ${comp.ruoli.join(' + ')})` : null;
  for (const g of game) {
    // "Brucia i bersagli con la Luce solare" a volte è solo un modo di dire: se la community ha misurato il pezzo e non parla mai dell'effetto, resta in dubbio.
    if (g.ruolo === 'genera' && g.kind === 'verb' && FIGURE[kw] && community && !FIGURE[kw].test(community) && !comp) { row(g.ruolo, g.prova, 'gioco', 'dubbio', { contro: 'Clarity descrive il pezzo e non nomina l\'effetto' }); continue; }
    if (g.ruolo === 'dubbio') row(known.size === 1 ? [...known][0] : null, g.prova, 'gioco', 'dubbio', { contro: against });
    else if (known.size && !known.has(g.ruolo) && !game.some(o => known.has(o.ruolo))) row(g.ruolo, g.prova, 'gioco', 'dubbio', { contro: against }); // dicono il contrario
    else row(g.ruolo, g.prova, 'gioco', 'confermato');
  }
  // Quello che il gioco tace ma la community ha misurato. Se il testo del gioco è dubbio, decide una persona.
  if (!game.some(g => g.ruolo === 'dubbio')) for (const ruolo of known) if (!out.some(o => o.ruolo === ruolo)) { const c = clar.find(r => r.ruolo === ruolo), said = c?.prova || comp?.prova?.[ruolo] || null; row(ruolo, said, c ? 'clarity' : 'compendium', said ? 'confermato' : 'dubbio'); } // senza la frase esatta non è una prova
  return out;
}

/** Due versioni dello stesso pezzo con la stessa frase, ma in una manca un pezzo di condizione ("Quando equipaggi una sottoclasse dell'arco o prismatica, …"): valgono tutte le condizioni insieme per tutte e due. */
function unite(rows) {
  const by = new Map(), core = (t) => t.toLowerCase().replace(/^quando equipaggi [^,]*, /, '').replace(/[^\p{L}]+/gu, ' ').trim();
  for (const r of rows) if (r.prova && r.stato === 'confermato' && r.fonte === 'gioco') { const k = [r.nome, r.parola, r.ruolo, core(r.prova)].join('|'); (by.get(k) || by.set(k, []).get(k)).push(r); }
  for (const l of by.values()) if (new Set(l.map(r => JSON.stringify(r.serve))).size > 1) {
    const serve = [], full = l.reduce((a, b) => b.prova.length > a.prova.length ? b : a);
    for (const n of l.flatMap(r => r.serve)) if (!serve.some(o => JSON.stringify(o) === JSON.stringify(n))) serve.push(n);
    const when = trigger(full.prova.replace(/^quando equipaggi [^,]*, /i, '').replace(/^./, c => c.toUpperCase()));
    for (const r of l) Object.assign(r, { serve, condizione: [serve.map(sayNeed).join(' e '), when].filter(Boolean).join('; ') });
  }
}

export function buildMarks(store, facts = FACTS) {
  const abilities = [...new Set(store.cat.prepare("SELECT DISTINCT name FROM catalog WHERE tbl = ? AND item_type = 19 AND redacted = 0 AND (plug_cat LIKE '%.supers' OR plug_cat LIKE '%.grenades' OR plug_cat LIKE '%.melee' OR plug_cat LIKE '%.aspects' OR plug_cat LIKE '%.totems')").all(ITEM).map(r => r.name))].filter(n => n && !/^Alloggiamento/.test(n));
  const rows = [], byId = new Map(), names = new Map(), label = new Map(KEYWORDS.map(k => [k.id, k.label]));
  const manual = new Map(MANUAL.map(m => [`${m.perk_id}|${m.parola}`, m]));
  // Una correzione può anche toccare una cosa sola e lasciare il resto alla lettura: "togli" un ruolo, "conferma" un contrasto solo apparente, "richiede" un pezzo in più, "aggiungi" un ruolo con la sua frase. I ruoli si sommano: togliere serve solo a correggere una lettura sbagliata, mai perché un'altra fonte dice altro.
  const fix = (id, kw, l) => { const m = manual.get(`${id}|${kw}`); if (!m) return l; if (m.ruoli) return [];
    const more = Object.entries(m.aggiungi || {}).map(([ruolo, a]) => ({ perk_id: id, nome: m.nome, parola: kw, ruolo, bersaglio: sideOf(kw), condizione: (a.serve || []).map(sayNeed).join(' e ') || null, serve: a.serve || [], prova: a.prova, fonte: a.fonte || 'manuale', stato: 'confermato', ricarica_s: null, quantita: a.quantita || null, si_somma: null }));
    return l.filter(r => !m.togli?.includes(r.ruolo) && !m.aggiungi?.[r.ruolo]).map(r => ({ ...r, ...(m.conferma && r.stato === 'dubbio' ? { stato: 'confermato', contro: undefined } : {}), ...(m.dubbio && (r.fonte !== 'gioco' || m.dubbio === 'gioco') ? { stato: 'dubbio', contro: m.perche } : {}), ...(m.richiede && (!m.su || m.su === r.ruolo) ? { serve: m.richiede, condizione: m.condizione || m.richiede.map(sayNeed).join(' e ') } : {}) })).concat(more); };
  const add = (r) => { rows.push(r); const k = String(r.perk_id); (byId.get(k) || byId.set(k, []).get(k)).push(r); };
  // Candidati: chi nomina la parola nel gioco (nella voce o nel suo perk) o nei dati della community.
  const ids = new Set();
  const hints = HINT.map(w => w.toLowerCase()), says = (d) => { const s = (d || '').toLowerCase(); return hints.some(w => s.includes(w)); }; // una lettura sola del catalogo, non una per parola
  for (const r of store.cat.prepare("SELECT id, description FROM catalog WHERE tbl = ? AND item_type = 19 AND description <> ''").iterate(ITEM)) if (says(r.description)) ids.add(r.id);
  const perks = store.cat.prepare("SELECT id, description FROM catalog WHERE tbl = ? AND description <> ''").all(PERK).filter(r => says(r.description)).map(r => Number(r.id));
  for (const r of store.cat.prepare('SELECT DISTINCT r.src_id AS id FROM json_each(?) j JOIN refs r ON r.dst = j.value JOIN tblnames t ON t.i = r.src_tbl AND t.name = ?').iterate(JSON.stringify(perks), ITEM)) ids.add(String(r.id));
  for (const id of Object.keys(facts)) ids.add(id);
  for (const id of clarityIdsWith(CLARITY)) ids.add(id);
  for (const id of ids) {
    const def = store.getDef(ITEM, id);
    if (def?.itemType !== 19 || def.redacted || !def.displayProperties?.name || GONE.test(def.itemTypeDisplayName || '') || COSMETIC.test(def.plug?.plugCategoryIdentifier || '') && !/masterwork$/.test(def.plug.plugCategoryIdentifier)) continue;
    names.set(id, def.displayProperties.name);
    const text = keywordText(store, id, def), com = clarityText(id);
    for (const kw of MARKED) for (const r of fix(id, kw, judge(kw, id, def.displayProperties.name, text, com, facts[id], abilities))) add(r);
  }
  const drop = new Set();
  for (const m of MANUAL) if (m.ruoli) {
    drop.add(`${m.perk_id}|${m.parola}`);
    const nome = names.get(String(m.perk_id)) || store.getDef(ITEM, m.perk_id)?.displayProperties?.name || m.nome, com = clarityText(m.perk_id);
    for (const ruolo of m.ruoli) add({ perk_id: String(m.perk_id), nome, parola: m.parola, ruolo, bersaglio: m.bersaglio || sideOf(m.parola), condizione: m.condizione || null, serve: m.serve || [], prova: m.prova, fonte: m.fonte || 'manuale', stato: m.stato || 'confermato', ...(m.contro ? { contro: m.contro } : {}),
      ricarica_s: m.ricarica_s ?? seconds(com), quantita: m.quantita ?? null, si_somma: m.si_somma ?? null });
  }
  unite(rows);
  // Le esotiche ereditano dai perk fissi.
  for (const { id } of store.cat.prepare('SELECT id FROM catalog WHERE tbl = ? AND item_type IN (2, 3) AND tier_type = 6 AND redacted = 0').all(ITEM)) {
    const def = store.getDef(ITEM, id), fixed = [...new Set((def?.sockets?.socketEntries || []).filter(s => s.singleInitialItemHash && !s.randomizedPlugSetHash).map(s => String(s.singleInitialItemHash >>> 0)))].filter(h => byId.has(h));
    if (fixed.length) byId.set(id, fixed.flatMap(h => byId.get(h).map(r => ({ ...r, via: r.nome }))));
  }
  return { rows, byId, drop, label, version: clarityVersion() };
}
