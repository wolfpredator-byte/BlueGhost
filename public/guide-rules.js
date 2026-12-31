// Il motore della creazione guidata (#/b-guida, builder-guida.js): quali traguardi ha ogni passo, se la build li raggiunge
// e quanto è adatto ogni pezzo, con il perché. Niente pagina qui dentro: si prova anche da solo, con Node.
// Le regole di fondo (ruoli delle armi, mod, posti sprecati) sono quelle di build-rules.js.
import { USES, NEEDS, THREATS, SURVIVE, ORB_FRAGMENTS, EXOTIC_ROLES, ROLE_LABEL, ARTIFACT_USE, rolesOf, support, elementsIn, idlePerk, reviewBuild, artFits, needsFor } from './build-rules.js';
import { readPerk, worksOn, trueKws, honest, forSuper } from './perk-needs.js';
import { expertsFor } from './expert-builds.js';
import { flowsOf, rateFlows } from './perk-flows.js';
export { honest };

// La seconda opinione: se chi studia il gioco usa questo pezzo con la stessa sottoclasse conta un po', mai più di una vera sinergia.
const EXPERT_MAX = 8;
const opinion = (hash, ctx) => { const x = ctx.subId ? expertsFor(ctx.subId, hash, ctx.skip) : { n: 0 }; return !x.n ? null : { score: EXPERT_MAX * x.n / Math.max(3, x.of), why: ['info', `${x.who.length > 1 ? 'Lo usano' : 'Lo usa'} ${x.who.slice(0, 2).join(' e ')} con questa sottoclasse (${x.n} ${x.n === 1 ? 'build studiata' : 'build studiate'} su ${x.of})`] }; };

export const STEPS = [
  { k: 'missione', t: 'Missione' }, { k: 'armi', t: 'Armi' }, { k: 'sotto', t: 'Sottoclasse' }, { k: 'eso', t: 'Esotica' },
  { k: 'stat', t: 'Armature' }, { k: 'mod', t: 'Mod' }, { k: 'manuf', t: 'Manufatto' }, { k: 'verifica', t: 'Verifica' }, // le mod vanno sui pezzi: prima i pezzi
];
// Da dove parte la build: il primo pezzo fissato decide l'ordine dei passi, così ogni scelta si appoggia a quella prima.
const ORDER = { x: ['eso', 'sotto', 'armi'], p: ['sotto', 'eso', 'armi'], s: ['sotto', 'eso', 'armi'], k: ['sotto', 'eso', 'armi'] };
export const stepsFor = (kind) => !ORDER[kind] ? STEPS : [STEPS[0], ...ORDER[kind].map(k => STEPS.find(s => s.k === k)), ...STEPS.slice(4)];
export const SLOTS = ['kinetic', 'energy', 'power'];
export const STAT_NAMES = ['Armi', 'Salute', 'Classe', 'Granata', 'Super', 'Corpo a corpo'];

// Ogni richiesta dell'attività si risolve in un passo preciso. "s" può venire anche da un'arma, ma si chiude con la sottoclasse.
const NEED_STEP = { o: 'armi', e: 'armi', h: 'armi', b: 'armi', s: 'sotto', m: 'mod', c: 'mod' };
export const NEED_ROLE = { o: 'clear', e: 'elite', h: 'hits', s: 'live' };
const ELEMENT_LABEL = { cinetica: 'cinetica', arco: 'ad arco', solare: 'solare', vuoto: 'da vuoto', stasi: 'da stasi', telascura: 'da telascura' };
const SHIELD_LABEL = { ...ELEMENT_LABEL, solare: 'solari' };
export const CHAMPIONS = { 1: 'campioni barriera', 2: 'campioni sovraccarichi', 3: 'campioni inarrestabili' };
const KILLS = /colp[oi] di grazia|sconfigg|sconfitt|uccision|uccider/i;

// ---------- parole chiave: chi dà e chi riceve ----------

/** others: [{ name, kws }]. Quanto si lega un pezzo al resto della build; una fonte in più di una cosa già abbondante non vale niente. */
export function linksOf(kws = [], others = []) {
  const out = { score: 0, why: [] };
  const by = (id, role) => others.filter(o => o.kws?.some(k => k.id === id && k.roles.includes(role))).map(o => o.name);
  for (const k of kws) {
    if (k.id === 'trascendenza') continue; // con una sottoclasse prismatica c'è sempre: non lega nessun pezzo a un altro
    const gens = by(k.id, 'genera'), uses = by(k.id, 'sfrutta');
    if (k.roles.includes('genera') && uses.length) {
      if (!gens.length) { out.score += 10; out.why.push(['si', `Genera ${k.label}, che serve a ${uses.slice(0, 2).join(' e ')} e oggi nessuno dà`]); }
      else if (gens.length === 1) { out.score += 3; out.why.push(['info', `Seconda fonte di ${k.label}`]); }
      else if (!k.roles.includes('sfrutta')) out.score -= 4, out.why.push(['no', `${k.label}: hai già ${gens.length} fonti, un'altra non la noteresti`]);
    }
    if (k.roles.includes('sfrutta')) {
      if (gens.length) { out.score += 8; out.why.push(['si', `Approfitta di ${k.label}, che arriva da ${gens.slice(0, 2).join(' e ')}`]); }
      else if (!k.roles.includes('genera') && k.id !== 'sfere') { out.score -= 3; out.why.push(['no', `Vuole ${k.label}, ma niente nella build la genera`]); }
    }
  }
  return out;
}
// Effetti che da soli ripuliscono i gruppi: servono anche se nessun altro pezzo li sfrutta.
export const AREA = { innesco: 'Innesco solare', bruciatura: 'Bruciatura', scossa: 'Scossa', 'carica-fulmine': 'Carica di fulmine', volatile: 'Volatile', sbrogliamento: 'Sbrogliamento', tessutoide: 'Tessutoidi', frantumare: 'Frantumare' };
// Quello che un esperto guarda in un pezzo oltre alle parole chiave: ricavato dalle build studiate (vedi EXPERTS in expert-builds.js).
const FINISH = /^\W*(?:le mosse finali|i colpi di grazia con (?:le )?mosse? final)/i;
const ALLIES = /^\W*(?:l'applicazione di [^.]* agli alleati|quando rianimi|curare gli alleati)/i;
const VALUES = [
  [/resistente ai danni|resistenza ai danni|riduc\w+ (?:i|dei|una parte dei) danni|meno danni/i, 8, 'Riduce i danni che subisci', 'd'],
  [/abilità di classe si ricarica|energia dell[ae] (?:abilità di classe|barricata|schivata|fonte)/i, 6, 'Fa tornare prima l\'abilità di classe'],
  [/energia della super|recupero della (?:tua )?super/i, 5, 'Fa tornare prima la super'],
  [/seconda carica|carica aggiuntiva|schivata aggiuntiva/i, 6, 'Dà una carica in più'],
  [/le tue abilità [^.]*infliggono danni aggiuntivi|danni delle tue abilità/i, 6, 'Più danni dalle abilità'],
];
const survives = (kws = []) => kws.filter(k => SURVIVE[k.id] && k.roles.includes('genera')).map(k => SURVIVE[k.id]);

// ---------- armi ----------

// Un'arma molto sotto le altre si può infondere: pesa poco, ma tra due quasi pari vince quella già pronta.
const lowPower = (w) => w.power && w.top - w.power > 100 ? Math.min(3, (w.top - w.power) / 150) : 0;
const GRADE = { S: 6, A: 5, B: 3, C: 1, D: 0, E: -1, F: -3 };

/**
 * Voto di un terzetto di armi per una missione. Prima conta coprire le richieste, poi non pagare due volte lo stesso ruolo.
 * weapons: [{ name, slot, sub, ammo, element, frame, exotic, grade }]
 */
export function trioScore(weapons, { use, needs = '', brief = null }) {
  const roles = weapons.map(rolesOf), has = (r) => roles.filter(l => l.includes(r)).length, damage = use === 'd';
  let s = 0;
  for (const [n, r] of Object.entries(NEED_ROLE)) if (needs.includes(n) && has(r)) s += n === 's' ? 9 : 24;
  if (needs.includes('b') && has('boss') && (has('clear') || has('hits'))) s += 24;
  if (damage) s += has('boss') ? 30 + 3 * (has('boss') - 1) : 0;
  else {
    if (has('boss')) s += 8;
    if (!needs.includes('o') && has('clear')) s += 5; // chi ripulisce serve quasi sempre
  }
  if (has('hits') > 1) s -= 12 * (has('hits') - 1);
  weapons.forEach((w, i) => {
    if (!roles[i].length) s -= 6;
    if (w.exotic) s += EXOTIC_ROLES[w.name] ? 10 : 5; // un'esotica non ha un voto del roll: vale quanto una leggendaria ben riuscita
    else if (w.ammo === 1 && !support(w) && !damage && !['g', 'p'].includes(use)) s -= weapons.some(o => o.ammo === 2) ? 3 : 8; // una primaria accanto a una speciale la usano anche gli esperti
    // Il grado allarga la scelta dei perk più di quanto alzi i danni: decide solo tra copie quasi pari. "fit" è quanto l'arma parla col resto della build.
    s += (GRADE[w.grade] ?? 0) + (w.tier || 0) * 0.8 + (w.fit || 0) - lowPower(w);
  });
  if (brief) {
    s += 14 * brief.champions.filter(c => weapons.some(w => w.stops === c)).length;
    s += 8 * brief.shields.filter(e => weapons.some(w => w.element === e)).length;
  }
  return s;
}

/** Le tre armi migliori tra quelle indicate, con una sola esotica. fixed: { slot: arma } da tenere. */
export function bestTrio(pool, ctx, fixed = {}) {
  const solo = (w) => trioScore([w], ctx);
  const lists = SLOTS.map(s => {
    if (fixed[s]) return [fixed[s]];
    const seen = new Set(), l = pool.filter(w => w.slot === s).sort((a, b) => solo(b) - solo(a)).filter(w => !seen.has(w.name) && seen.add(w.name));
    // I più forti da soli, più il migliore di ogni ruolo: un'arma mediocre da sola può essere l'unica a coprire una richiesta.
    const keep = new Set(l.slice(0, 16));
    for (const r of Object.keys(ROLE_LABEL)) l.filter(w => rolesOf(w).includes(r)).slice(0, 3).forEach(w => keep.add(w));
    for (const c of ctx.brief?.champions || []) l.filter(w => w.stops === c).slice(0, 3).forEach(w => keep.add(w));
    for (const e of ctx.brief?.shields || []) l.filter(w => w.element === e).slice(0, 2).forEach(w => keep.add(w));
    return keep.size ? [...keep] : [null];
  });
  let best = null;
  for (const a of lists[0]) for (const b of lists[1]) for (const c of lists[2]) {
    const t = [a, b, c].filter(Boolean);
    if (t.filter(w => w.exotic).length > 1) continue;
    const score = trioScore(t, ctx);
    if (!best || score > best.score) best = { score, weapons: t };
  }
  return best;
}

/** Quanto è adatta un'arma nel suo slot, tenendo le altre due. */
export function rateWeapon(w, others, ctx) {
  const { use, needs = '' } = ctx, roles = rolesOf(w), why = [], rest = w.exotic ? others.filter(o => !o.exotic) : others;
  const covered = (r) => rest.filter(o => rolesOf(o).includes(r));
  for (const [n, r] of Object.entries(NEED_ROLE)) if (needs.includes(n) && roles.includes(r)) {
    if (!covered(r).length) why.push(['si', `Copre "${NEEDS[n].toLowerCase()}", che le altre armi non coprono`]);
    else if (r !== 'hits') why.push(['info', `Copre anche "${NEEDS[n].toLowerCase()}", come ${covered(r)[0].name}`]);
  }
  if (roles.includes('hits') && covered('hits').length) why.push(['no', `Fa lo stesso lavoro di ${covered('hits')[0].name}`]);
  if (roles.includes('boss')) why.push([use === 'd' ? 'si' : 'info', use === 'd' ? 'Fa danni al boss: è il lavoro di questa build' : 'Fa anche danni al boss']);
  if (!roles.length) why.push(['no', 'Nessun ruolo preciso per questa missione']);
  if (w.exotic && EXOTIC_ROLES[w.name]) why.push(['si', 'Tra le più forti nel suo ruolo']);
  if (!w.exotic && w.ammo === 1 && !support(w) && !['g', 'p', 'd'].includes(use) && !rest.some(o => o.ammo === 2)) why.push(['no', 'Munizioni primarie: nei contenuti difficili una speciale rende di più']);
  if (w.stops && ctx.brief?.champions.includes(w.stops)) { const by = rest.find(o => o.stops === w.stops); why.push(by ? ['info', `Ferma i ${CHAMPIONS[w.stops]}, come ${by.name}`] : ['si', `Ferma i ${CHAMPIONS[w.stops]}`]); }
  if (ctx.brief?.shields.includes(w.element) && !rest.some(o => o.element === w.element)) why.push(['si', `Rompe gli scudi ${SHIELD_LABEL[w.element]}`]);
  why.push(...(w.fitWhy || []).slice(0, 2));
  if (lowPower(w)) why.push(['info', `Potere ${w.power}, ne hai a ${w.top}: prima va infusa`]);
  if (w.exotic && others.some(o => o.exotic)) why.push(['info', `Prende il posto di ${others.find(o => o.exotic).name}: una sola arma esotica`]);
  return { score: trioScore([...rest, w], ctx), why, roles: roles.map(r => ROLE_LABEL[r]) };
}

/** Il cambio di un'arma che copre una richiesta scoperta perdendo il meno possibile: { out, in }. */
export function weaponFix(need, weapons, pool, ctx) {
  let best = null;
  const ok = (ws) => /^champ/.test(need) ? ws.some(w => w.stops === Number(need.slice(5))) : /^shield/.test(need) ? ws.some(w => w.element === need.slice(6)) : need === 'boss' ? ws.some(w => rolesOf(w).includes('boss'))
    : need === 'b' ? ws.some(w => rolesOf(w).includes('boss')) && ws.some(w => rolesOf(w).some(r => ['clear', 'hits'].includes(r)))
      : ws.some(w => rolesOf(w).includes(NEED_ROLE[need]));
  for (const w of pool) {
    const next = [...weapons.filter(o => o.slot !== w.slot && !(w.exotic && o.exotic)), w];
    if (!ok(next)) continue;
    const score = trioScore(next, ctx) - 4 * (weapons.length + 1 - next.length); // meglio non svuotare uno slot
    if (!best || score > best.score) best = { score, in: w, out: weapons.find(o => o.slot === w.slot) || null };
  }
  return best;
}

// ---------- sottoclasse ed esotica ----------

const USE_WORDS = { g: ['Parte dalle granate, il cuore di questa build', 'Rende migliori le granate, il cuore di questa build'], p: ['Parte dal corpo a corpo, il cuore di questa build', 'Rende migliore il corpo a corpo, il cuore di questa build'] };
const STAT_WEIGHT = 0.35;

/**
 * Quanto è adatto un aspetto, un frammento, un'abilità o un'esotica.
 * piece: { name, description, kws, stats: [6 numeri], cap }
 * ctx: { use, needs, weapons, others: [{ name, kws }], targets, alive: già coperta la sopravvivenza }
 */
export function ratePiece(piece, ctx) {
  const { use, needs = '', weapons = [], others = [], targets = [], alive } = ctx, text = piece.description || '';
  piece = { ...piece, kws: forSuper(piece.kws, ctx.kit) };
  const l = linksOf(piece.kws, others), why = [...l.why];
  let score = l.score;
  const idea = ctx.focus && piece.kws?.find(k => k.id === ctx.focus);
  if (idea) { score += idea.roles.includes('genera') ? 14 : 9; why.unshift(['si', `${idea.roles.includes('genera') ? 'Dà' : 'Usa'} ${idea.label}, l'effetto da cui sei partito`]); }
  const saves = survives(piece.kws);
  if (saves.length && use !== 'd') {
    if (needs.includes('s') && !alive) { score += 16; why.unshift(['si', `Ti tiene in vita: ${saves.join(', ')}`]); }
    else { score += 3; why.push(['info', `Aiuta a restare in vita: ${saves.join(', ')}`]); }
  }
  // Nominare il corpo a corpo non basta: conta se la frase si attiva con questa build e se lavora davvero su quello.
  const works = USE_WORDS[use] ? worksOn(readPerk(text, ctx).live, use, { weapons, shields: ctx.brief?.shields }) : 0;
  if (works) { score += works === 2 ? 9 : 5; why.unshift(['si', USE_WORDS[use][works - 1]]); }
  for (const [re, pts, label, never] of VALUES) if (use !== never && re.test(text)) { score += pts; why.push(['si', label]); }
  // "Raccogliere una sfera fornisce…": di sfere ne arrivano di continuo, quindi l'effetto è quasi sempre attivo.
  if (use !== 'd' && /raccogliere [^.]*sfera di potere fornisce/i.test(text)) { score += 8; why.push(['si', 'Si attiva a ogni sfera raccolta, cioè di continuo']); }
  const has = (id) => others.some(o => o.kws?.some(x => x.id === id && x.roles.includes('genera')));
  if (/applichi più cariche|area d'effetto più ampia/i.test(text) && piece.kws?.some(k => has(k.id))) { score += 6; why.push(['si', 'Rende più forte un effetto che applichi già']); }
  if (piece.kws?.some(k => k.id === 'radiante' && k.roles.includes('genera')) && !has('radiante')) { score += 6; why.push(['si', 'Ti rende Radiante: più danni con tutte le armi']); }
  if (/torretta|agirà da solo|autonom[oa]/i.test(text) && use !== 'd') { score += 6; why.push(['si', 'Combatte per te mentre fai altro']); }
  // "Sconfiggere un bersaglio accecato crea un'esplosione accecante": il primo bersaglio deve accecarlo qualcun altro.
  const start = trueKws(piece.kws?.map(k => ({ ...k, marked: false })), text.split(/\.\s/)[0]).find(k => k.roles.includes('sfrutta') && piece.kws.some(x => x.id === k.id && x.roles.includes('genera') && (!x.marked || x.roles.includes('sfrutta'))) && !has(k.id));
  if (start && /^\W*(?:sconfigg|frantum|dopo aver|infligg|quando|mentre)/i.test(text)) { score -= 12; why.push(['no', `Parte solo se qualcosa applica già ${start.label}`]); }
  // Un effetto ad area che ancora manca ripulisce i gruppi anche da solo.
  const area = use === 'd' ? null : piece.kws?.find(k => AREA[k.id] && k.roles.includes('genera') && !others.some(o => o.kws?.some(x => x.id === k.id && x.roles.includes('genera'))));
  if (area && !FINISH.test(text)) { score += 7; why.push(['si', `Aggiunge ${AREA[area.id]}: danni ai gruppi`]); }
  if (FINISH.test(text)) { score = Math.min(score, 6) - 6; why.push(['no', 'Chiede mosse finali: succede di rado']); }
  if (ALLIES.test(text)) { score = Math.min(score, 6) - 4; why.push(['no', 'Conta sugli alleati: da solo rende poco']); }
  if (use === 'd' && needs.includes('c') && /\bsuper\b/i.test(text)) { score += 8; why.unshift(['si', 'Lavora sulla super, che in questa build fa danni']); }
  if (use === 'd' && KILLS.test(text)) { score -= 6; why.push(['no', 'Chiede uccisioni: nella fase danni non ne fai quasi mai']); }
  const idle = idlePerk({ description: text }, weapons);
  if (idle) { score -= 9; why.push(['no', `Sprecata: ${idle}`]); }
  if (ORB_FRAGMENTS.includes(piece.name)) { score -= 6; why.push(['no', 'Di sfere ce ne sono già tante: un altro posto si nota di più']); }
  // Che cosa lo fa partire e che cosa restituisce: due pezzi che si alimentano a vicenda valgono più di due che danno lo stesso effetto.
  const fl = rateFlows(flowsOf(readPerk(text, ctx).live), { others, use, targets });
  score += fl.score;
  if (works && fl.why.some(([t]) => t === 'si')) why.splice(0, why.length, ...why.filter(([, x]) => x !== USE_WORDS[use][works - 1])); // il giro dice già come, la frase generica non serve
  why.unshift(...fl.why.filter(([t]) => t === 'si').slice(0, 2)); why.push(...fl.why.filter(([t]) => t !== 'si').slice(0, 1));
  const op = use !== 'd' && opinion(piece.hash || piece.id, ctx);
  if (op) { score += op.score; why.push(op.why); }
  (piece.stats || []).forEach((v, i) => {
    if (!v) return;
    const big = targets[i] >= 100;
    if (v < 0 && targets[i] > 0) { score += v * STAT_WEIGHT * (big ? 1.4 : 0.8); why.push(['no', `${v} ${STAT_NAMES[i]}, una statistica che ti serve`]); }
    else if (v > 0 && targets[i] > 0) { score += v * STAT_WEIGHT * (big ? 1.4 : 0.8); why.push(['si', `+${v} ${STAT_NAMES[i]}`]); }
    else if (v < 0) why.push(['info', `${v} ${STAT_NAMES[i]}, che qui non ti serve`]);
  });
  return { score, why };
}

/**
 * Riempie una sottoclasse. sockets: [{ k, count, limit, initial, plugs: [{ hash, name, description, type, cap, kws, stats }] }]
 * keep: scelte da tenere { k: [hash] }. Torna { sel: { k: [hash] }, score, alive }.
 */
export function proposeSub(sockets, ctx, keep = {}) {
  const sel = {}, others = [...(ctx.others || [])];
  let total = 0, alive = ctx.alive;
  const take = (s, p, score) => { (sel[s.k] ||= []).push(p.hash); others.push({ name: p.name, kws: forSuper(p.kws, ctx.kit), flows: flowsOf(p.description) }); total += score; if (survives(p.kws).length) alive = true; };
  const rate = (p) => ratePiece(p, { ...ctx, others, alive }).score;
  const order = [...sockets].sort((a, b) => rank(a) - rank(b));
  function rank(s) { return s.limit === 'cap' ? 2 : s.count > 1 ? 1 : 0; }
  let cap = 0;
  for (const s of order) {
    const room = s.limit === 'cap' ? Math.min(s.count, cap) : s.count || 1;
    const kept = (keep[s.k] || []).map(h => s.plugs.find(p => p.hash === h)).filter(Boolean).slice(0, room);
    kept.forEach(p => take(s, p, rate(p)));
    while ((sel[s.k]?.length || 0) < room) {
      const left = s.plugs.filter(p => !sel[s.k]?.includes(p.hash));
      if (!left.length) break;
      // Gli aspetti con più slot per i frammenti valgono un po' di più; a parità resta la scelta di partenza del gioco.
      const best = left.map(p => [p, rate(p) + (p.cap || 0) * 2 + (p.hash === s.initial ? 0.5 : 0)]).sort((a, b) => b[1] - a[1])[0];
      take(s, best[0], best[1]);
    }
    if (rank(s) === 1) cap = (sel[s.k] || []).reduce((a, h) => a + (s.plugs.find(p => p.hash === h)?.cap || 0), 0);
  }
  return { sel, score: total, alive };
}

// Elemento richiesto da un'esotica: "super solare", "granata ad arco"… Se la sottoclasse è di un altro elemento, non fa niente.
const ABILITY_ELEMENT = /\b(super|granat[ae]|abilità|corpo a corpo(?: potenziat[oi])?)\s+(ad arco|solar[ei]|da vuoto|da stasi|da telascura)/gi;

/**
 * Esotica dell'armatura. abilities: ogni abilità e aspetto di tutte le sottoclassi { name, here: c'è in questa sottoclasse, on: scelta }.
 * Se l'esotica nomina un'abilità che non hai, è un posto sprecato: è l'errore più comune.
 */
/**
 * L'abilità è nominata nel testo? I testi ufficiali accorciano e mettono al plurale: "Coltello di prossimità" è il
 * "Coltello esplosivo di prossimità", "Granate del crepuscolo" è la "Granata del crepuscolo". Contano la prima e l'ultima parola, vicine.
 */
export function namesAbility(text, name) {
  const plain = (x) => x.replace(/[’‘]/g, '\''), short = plain(name).split(/:| - /)[0].trim(), body = plain(text);
  if (short.length > 5 && body.includes(short)) return true;
  const words = short.split(/[\s']+/).filter(w => w.length > 3);
  if (words.length < 2) return false;
  const stem = (w) => w.replace(/[aeiouàèéìòù]+$/i, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?:^|[^\\p{L}])${stem(words[0])}\\p{L}{0,2}(?:[\\s'][\\p{L}]+){0,2}[\\s']${stem(words.at(-1))}\\p{L}{0,2}(?![\\p{L}])`, 'u').test(body);
}
export function rateExotic(exo, ctx) {
  const text = (exo.effect || []).map(e => e.text).join('\n'), base = ratePiece({ ...exo, description: text }, ctx);
  let { score } = base;
  const why = [...base.why];
  // "Converti la granata in un'Anima ad arco": quella la dà l'esotica, non la chiede.
  const gift = (name) => new RegExp(`(?:in un[a']?\\s?|ottieni (?:un[a']?\\s?)?|evoca (?:un[a']?\\s?)?|crea (?:un[a']?\\s?)?)${name.split(/:| - /)[0].trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i').test(text.replace(/[’‘]/g, '\''));
  const named = (ctx.abilities || []).filter(a => namesAbility(text, a.name) && !gift(a.name));
  const names = [...new Set(named.map(a => a.name))];
  let ask = null;
  if (names.length) {
    const on = named.filter(a => a.on), here = named.filter(a => a.here);
    if (on.length) { score += 14; why.unshift(['si', `Potenzia ${on[0].name}, che hai scelto`]); }
    else if (here.length) { score += 2; ask = here[0]; why.unshift(['info', `Funziona con ${here[0].name}: qui c'è, ma non l'hai scelta`]); }
    else { score -= 25; why.unshift(['no', `Funziona con ${names[0]}, che questa sottoclasse non ha`]); }
  }
  const elements = [...text.matchAll(ABILITY_ELEMENT)].flatMap(m => elementsIn(m[2].toLowerCase()));
  if (elements.length && ctx.elements?.length && !elements.some(e => ctx.elements.includes(e))) {
    score -= 20; why.unshift(['no', `Vuole abilità ${ELEMENT_LABEL[elements[0]]}: non le hai`]);
  }
  // La condizione prima dell'effetto: se nella build niente la soddisfa, l'esotica resta spenta.
  const read = readPerk(text, ctx);
  if (read.dead && !why.some(([t, x]) => t === 'no' && /^(Funziona con|Vuole abilità)/.test(x))) { score -= 20; why.unshift(['no', `Qui non si attiva: ${read.lack}`]); }
  else if (/grovigli/i.test(read.live) && ctx.elements?.includes('telascura')) { score += 9; why.unshift(['si', 'Usa i grovigli, che con la telascura crei']); } // non sono tra le parole chiave
  // "Mentre sei invisibile, …": senza una fonte di quell'effetto l'esotica non parte, anche se il testo dice che poi lo dà agli alleati.
  const others = ctx.others || [];
  for (const k of exo.kws || []) {
    const when = new RegExp(`(?:mentre|quando) (?:sei|hai|è attiv\\w|possiedi)[^.,]{0,30}${k.label.toLowerCase().slice(0, 8)}`, 'i');
    const before = text.slice(0, text.search(when)); // "diventano una protezione aggiuntiva. Quando hai una protezione aggiuntiva…": se la dà da sola
    if (when.test(text) && !trueKws([{ ...k, marked: false }], before).some(x => before && x.roles !== k.roles && x.roles.includes('genera')) && !others.some(o => o.kws?.some(x => x.id === k.id && x.roles.includes('genera')))) { score -= 25; why.unshift(['no', `Vuole ${k.label}, ma niente nella build la genera`]); }
  }
  // "L'arma equipaggiata (fucile automatico o mitragliatrice)": rende solo se la usi, e tu la usi.
  const suited = text && (ctx.weapons || []).find(w => suitsText(text, w));
  if (suited) { score += 14; why.unshift(['si', `Potenzia il tuo tipo di arma: ${suited.name}`]); }
  // Ciò che gli esperti cercano in un'esotica: un'arma che non si ferma mai, danni dove la build li fa, abilità che tornano prima.
  if (ctx.use !== 'd' && /ricarica(?:no)? (?:istantaneamente|costantemente|automaticamente)?[^.]{0,40}(?:tutte le tue armi|dell'arma equipaggiata|l'arma equipaggiata)/i.test(text)) { score += 10; why.unshift(['si', 'Ricarica le armi da sola: non smetti mai di sparare']); }
  if (/le tue armi (?:ottengono|infliggono)[^.]{0,80}danni/i.test(text)) { score += 8; why.unshift(['si', 'Più danni con tutte le armi']); }
  if (ctx.use === 'p' && /(?:aument\w+|crescenti|più)[^.]{0,20}danni (?:del |con il )?corpo a corpo|danni (?:del )?corpo a corpo (?:crescenti|aumentati)/i.test(text)) { score += 10; why.unshift(['si', 'Aumenta i danni del corpo a corpo']); }
  if (/le tue abilità[^.]{0,60}si ricaricano più velocemente/i.test(text)) { score += 6; why.unshift(['si', 'Tutte le abilità tornano prima']); }
  if (!text) why.push(['info', 'L\'effetto dipende dai due Spiriti della tua copia']);
  const linked = why.some(([t]) => t === 'si');
  // In una build di granate o corpo a corpo l'esotica è il posto che conta di più: meglio se lavora su quello.
  // Una che difende e basta è un ripiego: la difesa la danno già frammenti, mod e manufatto.
  if (USE_WORDS[ctx.use]) { const w = worksOn(read.live, ctx.use, ctx); if (w === 2) score += 6; else if (!w && !why.some(([t, x]) => t === 'si' && /^Potenzia/.test(x))) score -= 8; }
  // Se potenzia un'abilità che hai scelto non è mai sprecata, anche se una sua frase parla di armi che non hai.
  const lit = why.some(([t, x]) => t === 'si' && /^Potenzia .* che hai scelto$/.test(x));
  const dead = why.some(([t, x]) => t === 'no' && !(lit && /^Sprecata/.test(x)) && (/^(Funziona con|Vuole abilità|Sprecata|Qui non si attiva)/.test(x) || (/^Vuole .* niente nella build/.test(x) && !linked)));
  return { score: dead ? Math.min(score, -15) : score, why, ask, linked, dead }; // spenta resta spenta, anche se il testo parla di cure
}

// ---------- mod ----------

/** L'esotica chiede un certo tipo o elemento di arma, e questa lo è. */
export const suitsText = (text, w) => !!idlePerk({ description: text }, [{}]) && !idlePerk({ description: text }, [w]);

export const PIECES = { helmet: 'Elmo', arms: 'Guanti', chest: 'Corazza', legs: 'Gambali', classItem: 'Oggetto di classe' };
export const pieceGoal = (slot, use, needs = '') => ({
  helmet: use === 'd' ? (needs.includes('c') ? 'Far tornare la super, che qui fa danni' : 'Usare meglio l\'arma del boss') : 'Non restare senza munizioni pesanti',
  arms: use === 'g' ? 'Una sfera a ogni granata' : use === 'p' ? 'Una sfera a ogni corpo a corpo' : use === 'd' ? 'Ricaricare e cambiare arma più in fretta' : 'Ricaricare in fretta e riavere le abilità',
  chest: 'Reggere i danni che arrivano davvero',
  legs: use === 'd' ? 'Tre Picchi: più danni con l\'arma principale' : ['g', 'p'].includes(use) ? 'Trasformare le sfere in energia per le abilità' : 'Munizioni di riserva e Carica di armatura',
  classItem: use === 'd' ? 'Riavere le abilità senza uccidere' : 'Munizioni speciali dalle mosse finali',
}[slot]);

/** Cosa succede mettendo questa mod: i nuovi problemi che nascono rispetto a prima. */
export function modTrouble(slot, name, build) {
  const before = new Set(reviewBuild(build).checks.filter(c => c.area === 'mod').map(c => c.text.split(':')[0]));
  const next = reviewBuild({ ...build, mods: { ...build.mods, [slot]: [...(build.mods[slot] || []), { name }] } }).checks;
  return next.find(c => c.area === 'mod' && c.level === 'bad' && c.text.includes(name) && !before.has(c.text.split(':')[0]))?.text || '';
}

// ---------- manufatto ----------

/** Voto di una caratteristica del manufatto per questa build. */
export function rateArt(perk, ctx) {
  const { weapons = [], use } = ctx, idle = idlePerk(perk, weapons), text = perk.description || '';
  if (idle) return { score: -20, dead: true, why: [['no', `Sprecata: ${idle}`]] };
  // Si attiva grazie a sottoclasse, armi ed esotica. Un'altra caratteristica non basta: sarebbero due posti spesi su un elemento che non usi.
  const read = readPerk(text, { ...ctx, others: ctx.own || ctx.others });
  if (read.dead) return { score: -20, dead: true, why: [['no', `Qui non si attiva: ${read.lack}`]] };
  const r = ratePiece({ ...perk, description: read.live, stats: null }, { ...ctx, weapons: [] }), gun = read.by.find(x => x !== 'sub');
  if (read.by.includes('sub')) { r.score += 7; r.why.unshift(['si', 'È dell\'elemento della tua sottoclasse']); }
  if (gun) { r.score += 6; r.why.unshift(['si', `Lavora con ${gun}`]); }
  else if (weapons.some(w => idlePerk({ description: read.live }, [{ sub: -1 }]) && !idlePerk({ description: read.live }, [w]))) { r.score += 6; r.why.unshift(['si', 'Parla di un tipo di arma che hai']); }
  // Un'arma sola di un altro elemento non fa una build di quell'elemento: vale, ma dopo tutto quello che parla della sottoclasse.
  if (gun && !read.by.includes('sub') && ctx.elements?.length && r.score > 0) r.score /= 3;
  // Chi parte da un campione serve solo dove ce ne sono: con un'attività scelta lo si sa, senza vale la metà.
  if (/stord\p{L}+ un campione|danneggiare un campione|danni ai campioni/iu.test(read.live.split(/\.\s/)[0])) {
    if (ctx.brief && !ctx.brief.champions.length) return { score: -20, dead: true, why: [['no', 'Qui non si attiva: in questa attività non ci sono campioni']] };
    if (!ctx.brief && r.score > 0) r.score /= 2;
  }
  if (/anti-|campion/i.test(text) && use !== 'd') { r.score += 1; r.why.push(['info', 'Utile contro i campioni']); }
  return r;
}
const STAT_WORD = [/\barmi\b/, /\bsalute\b/, /\bclasse\b/, /\bgranat/, /\bsuper\b/, /corpo a corpo/];
/** Il bonus di un set (2 o 4 pezzi): si legge come una caratteristica, più le statistiche che alza. known: il parere degli esperti per questa missione. */
export function rateBonus(perk, ctx, known = '') {
  const r = rateArt(perk, ctx), text = (perk.description || '').toLowerCase();
  if (r.dead) return r;
  const up = (text.match(/statistic\p{L}+[^.]*/gu) || []).join(' '), i = up ? STAT_WORD.findIndex((re, n) => re.test(up) && ctx.targets?.[n] > 0) : -1;
  if (i >= 0) { r.score += 5; r.why.unshift(['si', /in base alla tua statistic/.test(text) ? `Cresce con la statistica ${STAT_NAMES[i]}, che in questa build è tra quelle alte` : `Alza la statistica ${STAT_NAMES[i]}, che questa build usa`]); }
  if (known) { r.score += 10; r.why.unshift(['si', `${known[0].toUpperCase()}${known.slice(1)}`]); }
  return r;
}
/** Quanto pesa un punto di statistica mancante accanto al voto di un bonus. */
export const lackCost = (final, targets) => targets.reduce((a, t, i) => a + Math.max(0, t - final[i]) * STAT_WEIGHT * (t >= 100 ? 1.4 : 0.8), 0);
/** Le sette caratteristiche migliori di un manufatto, rispettando i posti per grado. */
export function fillArt(relic, ctx, keep = []) {
  const all = relic.tiers.flatMap(t => t.perks.map(p => ({ ...p, grade: t.grade })));
  const got = all.filter(p => keep.includes(p.hash)).map(p => ({ ...p, r: rateArt(p, ctx) }));
  // Una alla volta: quelle già prese contano, perché una può dare l'effetto che serve a un'altra.
  while (got.length < 7) {
    const c = { ...ctx, own: ctx.others || [], others: [...(ctx.others || []), ...got] };
    const next = all.filter(p => !got.some(g => g.hash === p.hash) && artFits([...got, p].map(x => x.grade))).map(p => ({ ...p, r: rateArt(p, c) })).filter(p => p.r.score > -10).sort((a, b) => b.r.score - a.r.score || a.grade - b.grade)[0];
    if (!next) break;
    got.push({ ...next, flows: flowsOf(next.description) });
  }
  return { perks: got, score: got.reduce((a, p) => a + p.r.score, 0) - 12 * (7 - got.length), good: got.filter(p => p.r.score > 0).length, best: got.filter(p => p.r.score > 0).sort((a, b) => b.r.score - a.r.score).slice(0, 3).map(p => p.name) };
}
export const artHint = (id, use) => ARTIFACT_USE[id]?.[use === 'd' ? 'd' : 'i'] || '';

// ---------- traguardi ----------

/**
 * Il traguardo della build, diviso per passo: [{ id, step, label, state, text }].
 *   state: 'ok' raggiunto · 'no' manca · 'warn' si può andare avanti, ma c'è da ragionare
 * b: { cls, use, needs, threats, weapons, sub: { name, picked, single, aspects, aspectMax, frags, fragMax } | null, parts, exo: { name, dead, why, ask, owned } | null,
 *      mods, energy: { slot: punti usati }, relic, art: [{ name, description }], targets, set: { final, chosen } | null, statMods, profile }
 */
export function goalsOf(b) {
  const out = [], put = (step, id, state, label, text = '', extra = {}) => out.push({ step, id, state, label, text, ...extra });
  const review = reviewBuild({ use: b.use, needs: b.needs, threats: b.threats, weapons: b.weapons, mods: b.mods, art: b.art, parts: b.parts, targets: b.targets });
  const checks = (area, level) => review.checks.filter(c => c.area === area && c.level === level);

  const free = b.use === 'l'; // un po' ovunque: niente momento, richieste o minacce da scegliere
  put('missione', 'use', b.use ? 'ok' : 'warn', 'Dove la usi', b.use ? USES[b.use].label : 'Se non lo scegli, la costruisco per giocare un po\' ovunque.');
  if (!free) put('missione', 'needs', b.needs ? 'ok' : 'warn', 'Cosa ti aspetta', b.needs ? [...b.needs].map(k => NEEDS[k]).join(' · ') : 'Se lo dici, i passi dopo sono più precisi.');
  if (b.use !== 'd' && !free) put('missione', 'threats', b.threats ? 'ok' : 'warn', 'Da cosa ti difendi', b.threats ? [...b.threats].map(k => THREATS[k][0]).join(' · ') : 'Se non lo sai, il busto resta sulle esplosioni.');
  if (b.anchor) put('missione', 'anchor', b.anchor.held ? 'ok' : 'warn', 'Costruita attorno a', b.anchor.name + (b.anchor.held ? '' : ': non è più nella build'));
  if (!b.use) return { goals: out, review };

  // Armi: una riga per ogni richiesta che si risolve con un'arma.
  const need = (k) => { const c = review.cover.find(x => x.need === k); if (c) put(NEED_STEP[k], `need-${k}`, c.ok ? 'ok' : 'no', c.label, c.ok ? c.by.slice(0, 4).join(', ') : c.text, { need: k }); };
  for (const k of ['o', 'e', 'h', 'b']) if (needsFor(b.use).includes(k)) need(k);
  if (b.use === 'd') { const boss = b.weapons.filter(w => rolesOf(w).includes('boss')); put('armi', 'boss', boss.length ? 'ok' : 'no', 'Un\'arma che fa danni al boss', boss.map(w => w.name).join(', ') || 'Di solito è quella pesante.', { need: 'boss' }); }
  put('armi', 'slots', b.weapons.length === 3 ? 'ok' : 'no', 'Tre slot occupati', b.weapons.length === 3 ? '' : `Ne hai ${b.weapons.length}.`);
  if (b.weapons.length > 1) { const t = checks('armi', 'tip'); put('armi', 'double', t.length ? 'warn' : 'ok', 'Nessun ruolo pagato due volte', t.map(c => c.text).join(' ')); }

  // L'attività scelta: scudi e campioni dichiarati da Bungie per quella difficoltà.
  for (const c of b.brief?.champions || []) { const by = b.weapons.filter(w => w.stops === c).map(w => w.name);
    put('armi', `champ${c}`, by.length ? 'ok' : 'no', `Fermare i ${CHAMPIONS[c]}`, by.join(', ') || 'Nessuna delle tue armi li ferma.', { need: `champ${c}` }); }
  for (const e of b.brief?.shields || []) { const by = b.weapons.filter(w => w.element === e).map(w => w.name), sub = b.elements?.includes(e);
    put('armi', `shield${e}`, by.length || sub ? 'ok' : 'warn', `Rompere gli scudi ${SHIELD_LABEL[e]}`, by.join(', ') || (sub ? 'Con le abilità della sottoclasse.' : 'Con un altro elemento ci vuole di più.'), { need: `shield${e}` }); }

  // Sottoclasse.
  const s = b.sub;
  put('sotto', 'sub', s ? 'ok' : 'no', 'Sottoclasse scelta', s?.name || '');
  if (s) {
    put('sotto', 'single', s.picked >= s.single ? 'ok' : 'no', 'Super e abilità', s.picked >= s.single ? '' : `Ne mancano ${s.single - s.picked}.`);
    put('sotto', 'full', s.aspects >= s.aspectMax && s.fragMax && s.frags >= s.fragMax ? 'ok' : 'no', 'Aspetti e frammenti senza posti vuoti', `${s.aspects} di ${s.aspectMax} aspetti, ${s.frags} di ${s.fragMax} frammenti`);
  }
  need('s');
  for (const c of checks('sotto', 'tip')) put('sotto', `tip-${c.text.slice(0, 20)}`, 'warn', 'Un frammento che si nota poco', c.text);

  // Esotica: c'è, e fa davvero qualcosa in questa build.
  put('eso', 'exo', b.exo ? 'ok' : 'no', 'Un\'armatura esotica', b.exo?.name || '');
  if (b.exo) put('eso', 'exo-works', b.exo.dead ? 'no' : b.exo.ask || !b.exo.linked ? 'warn' : 'ok', 'Il suo effetto si attiva in questa build', b.exo.why || '', { ask: b.exo.ask });
  if (b.exo && b.profile && !b.exo.owned) put('eso', 'exo-own', 'warn', 'Ce l\'hai', 'Non è tra i tuoi oggetti: la build resta un piano.');

  // Mod.
  const chest = (b.mods.chest || []).map(m => m.name), wanted = [...b.threats].map(k => THREATS[k]);
  need('m'); need('c');
  const lacking = wanted.filter(([, n]) => !chest.includes(n));
  const armored = chest.some(n => /^(resistenza|smorzatore)/i.test(n));
  put('mod', 'chest', !armored ? 'no' : lacking.length ? 'warn' : 'ok', wanted.length ? `Busto contro: ${wanted.map(t => t[0].toLowerCase()).join(', ')}` : 'Una resistenza sul busto', !armored ? 'Senza resistenze prendi tutti i danni.' : lacking.length ? `Manca ${lacking.map(t => t[1]).join(', ')}.` : chest.join(', '));
  if (b.use === 'd') { const n = Object.values(b.mods).flat().filter(m => /^picco/i.test(m.name)).length; put('mod', 'surge', n >= 3 ? 'ok' : 'no', 'Tre Picchi per l\'arma principale', `${n} di 3`); }
  if (!Object.values(b.mods).flat().length) put('mod', 'waste', 'no', 'Ogni mod serve a qualcosa', 'Ancora nessuna mod.');
  else {
  const waste = checks('mod', 'bad').filter(c => !/^Nessuna resistenza/.test(c.text));
  put('mod', 'waste', waste.length ? 'no' : 'ok', 'Ogni mod serve a qualcosa', waste.map(c => c.text).join(' '));
  const roomy = Object.keys(PIECES).filter(p => 10 - (b.energy[p] || 0) >= 3).length;
  put('mod', 'room', roomy >= (b.statMods || 3) ? 'ok' : 'warn', 'Spazio per le mod da +10', `Ci stanno su ${roomy} pezzi su 5${b.statMods > roomy ? `, ma le armature scelte ne chiedono ${b.statMods}` : ''}.`);
  }

  // Manufatto.
  put('manuf', 'relic', b.relic ? 'ok' : 'no', 'Manufatto scelto', b.relic || '');
  if (b.relic) {
    put('manuf', 'seven', b.art.length === 7 ? 'ok' : 'no', 'Sette posti usati', `${b.art.length} di 7`);
    const idle = b.idleArt || [];
    put('manuf', 'idle', idle.length ? 'no' : 'ok', 'Tutte si attivano in questa build', idle.join('. '));
  }

  // Statistiche e armature.
  put('stat', 'targets', b.targets.some(Boolean) ? 'ok' : 'no', 'Obiettivi in ordine di importanza', b.targets.map((v, i) => v ? `${STAT_NAMES[i]} ${v}` : '').filter(Boolean).join(' · '));
  if (b.profile) {
    put('stat', 'set', b.set?.chosen ? 'ok' : 'no', 'Cinque armature tue', b.set?.chosen ? '' : 'Scegli uno dei set trovati.');
    if (b.set?.chosen) {
      // Il traguardo è quello iniziale: averlo abbassato per far tornare i conti non vuol dire averlo raggiunto.
      const goal = b.goal?.some(Boolean) ? b.goal : b.targets, short = goal.map((t, i) => Math.max(0, t - b.set.final[i]));
      put('stat', 'reach', short.some(Boolean) ? 'warn' : 'ok', 'Il set arriva agli obiettivi', short.map((v, i) => v ? `${STAT_NAMES[i]} −${v}` : '').filter(Boolean).join(', ') + (b.better ? '. Con le armature che hai ora puoi avvicinarti di più.' : ''), { better: !!b.better });
    }
  }
  return { goals: out, review };
}
