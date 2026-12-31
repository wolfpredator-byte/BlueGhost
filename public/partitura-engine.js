// La Partitura (#/partitura): il motore. Una build si legge come uno spartito: le colonne sono i momenti dello scontro, le righe i pezzi.
// Ogni pezzo "suona" in certi momenti, e per ogni nota c'è un perché. Da qui escono le stesure, i vuoti e i cambi che li riempiono.
// Come funzionano armi, effetti e perk viene dalle regole già raccolte nel progetto (build-rules, build-why, perk-needs); i pesi sono stime
// per ordinare le scelte, non danni calcolati. Niente pagina qui dentro: si prova anche con Node.
import { rolesOf, idlePerk, artFits } from './build-rules.js';
import { EFFECT, clean } from './build-why.js';
import { honest, readKws, readPerk } from './perk-needs.js';

const CHAMP = { 1: 'barriera', 2: 'sovraccarichi', 3: 'inarrestabili' };
export const GUNS = ['kinetic', 'energy', 'power'], KIT = ['super', 'melee', 'grenade', 'class'];

/** I momenti di uno scontro. weight: quanto conta non restare scoperti lì. */
export function momentsOf({ champions = [], solo = true, light = false } = {}) {
  return [
    { k: 'gruppi', name: 'Gruppi', ask: 'Arrivano tanti nemici insieme e vanno tolti in fretta.', weight: light ? 1.5 : 1.1 },
    { k: 'forti', name: 'Nemici forti', ask: 'Pochi bersagli con tanta salute, che non puoi ignorare.', weight: light ? 0.6 : 0.9 },
    ...champions.map(c => ({ k: `c${c}`, champ: c, name: `Campioni ${CHAMP[c]}`, ask: `Qui ci sono campioni ${CHAMP[c]}: senza chi li ferma, si rimettono in piedi.`, weight: 1.1 })),
    { k: 'vivo', name: 'Sotto tiro', ask: 'Ti sparano addosso e devi restare in piedi.', weight: solo && !light ? 1.5 : light ? 0.6 : 1 },
    { k: 'prepara', name: 'Prima dei danni', ask: 'Pochi secondi per potenziare te o indebolire il boss.', weight: light ? 0.3 : 0.8 },
    { k: 'boss', name: 'Danni al boss', ask: 'La finestra in cui si decide quante fasi servono.', weight: light ? 0.5 : 1.4 },
    { k: 'ripresa', name: 'Ripresa', ask: 'Tornano abilità, super e munizioni per ricominciare.', weight: 0.7 },
  ];
}

// ---------- le note di ogni pezzo ----------

// Che cosa porta un effetto, e in quale momento.
const FX = {
  scossa: [['gruppi', .55], ['c2', .45]], innesco: [['gruppi', .55], ['forti', .3], ['c3', .45]], volatile: [['gruppi', .55]], sbrogliamento: [['gruppi', .5], ['forti', .2]], frantumare: [['gruppi', .45], ['c3', .45]],
  cristallo: [['gruppi', .4], ['vivo', .2]], tessutoide: [['gruppi', .45]], 'carica-fulmine': [['gruppi', .35], ['forti', .3]], bruciatura: [['gruppi', .35]], 'macchia-solare': [['gruppi', .4]],
  accecamento: [['vivo', .4], ['c3', .45]], sospensione: [['vivo', .5], ['forti', .3], ['c3', .45]], soppressione: [['vivo', .35], ['c2', .45]], congelamento: [['vivo', .4], ['forti', .25]], rallentamento: [['vivo', .25], ['c2', .45]], recisione: [['vivo', .5]],
  ristoro: [['vivo', .8]], cura: [['vivo', .65]], divoramento: [['vivo', .85], ['ripresa', .3]], 'protezione-aggiuntiva': [['vivo', .55]], 'maglia-intessuta': [['vivo', .75]], 'armatura-gelo': [['vivo', .65]], invisibilita: [['vivo', .65]],
  radiante: [['prepara', .8], ['c1', .45]], indebolimento: [['prepara', .85], ['boss', .15]], trascendenza: [['ripresa', .35], ['boss', .2]],
  'traccia-ionica': [['ripresa', .5]], pirospirito: [['ripresa', .45]], breccia: [['ripresa', .4]], sfere: [['ripresa', .45]],
};
// Regola generale del gioco, non scritta nel testo del singolo pezzo: la pagina lo dice.
const STUNS = { c1: 'perfora lo scudo dei campioni barriera', c2: 'interrompe i campioni sovraccarichi', c3: 'stordisce i campioni inarrestabili' };

// Le super si dividono per come fanno danni. Conoscenza di gioco: il testo non lo dice.
const BURST = /collisione fulminea|arsenale del crepuscolo|tempesta incombente|tempesta saettante|silenzio e fragore|pistola d'oro - tiratore|sbarramento affilato|bomba nova|onda del caos|tempesta d'aghi|faretra/i;
const HELP = /sorgente di radianza|guardia dell'alba|trappola mortale/i;

const KILL = /uccision|colp[io] di grazia|sconfigg|eliminar/i, MORE = /danni[^.]*(?:aument|maggior|bonus|aggiuntiv|extra|in più)|(?:aument|potenzi)[^.]*danni|più danni/i;
function readText(text, kind) {
  const out = [];
  for (const raw of (text || '').split(/(?<=[.!?])\s+|\n+/)) {
    const s = clean(raw).replace(/^\p{Ll}/u, c => c.toUpperCase()), t = s.toLowerCase();
    if (!t || /^[+-]?\d/.test(t)) continue;
    if (/resistenza ai danni|riduc\p{L}*[^.]*danni|subisci meno|danni subiti|rigenera\p{L}* (?:la |della )?salute|recuper\p{L}*[^.]*salute/iu.test(t)) out.push(['vivo', .45, s]);
    // "Consumando l'energia delle granate" è il contrario di riaverla: quello che si spende non conta come ripresa.
    const back = t.replace(/(?:consum|spend|esaur)\p{L}*[^,.;:]*/gu, ''), gain = /forni|ricaric|otten|ottien|gener|ripristin|crea|riemp|trasfer|restitu|recuper|aument|conferi|dà |ricev/.test(back);
    if (gain && /energia (?:de|al|bonus|per)|ricaric\p{L}*[^.]*(?:granat|corpo a corpo|abilit|super)|sfer[ae] di potere/iu.test(back)) out.push(['ripresa', .4, s]);
    if (gain && /munizion|(?:ricaric|riempi|trasferi)\p{L}*[^.]*(?:arm[ai]|caricator)/iu.test(back)) out.push(['ripresa', .3, s]);
    if (MORE.test(t) && !/contro i guardiani/.test(t)) {
      if (/\bsuper\b/.test(t)) out.push(['boss', .45, s]);
      else if (KILL.test(t)) out.push(['gruppi', .35, s]);
      else if (/granat|corpo a corpo/.test(t) && kind !== 'arma') out.push(['forti', .4, s]);
      else out.push(['boss', .35, s], ['forti', .2, s]);
    }
    if (/esplo[ds]|\bcatena|bersagli vicini|nemici vicini/.test(t) && /dann/.test(t)) out.push(['gruppi', .3, s]);
  }
  return out;
}

const ROLE = {
  clear: [['gruppi', .8, 'abbatte i gruppi in pochi colpi']], hits: [['gruppi', .45, 'tiene il fuoco addosso a molti bersagli']], elite: [['forti', .85, 'concentra i danni su un bersaglio duro'], ['boss', .3, 'aggiunge danni quando la pesante è scarica']],
  boss: [['boss', .85, 'è la tua arma da finestra danni'], ['forti', .3, 'se serve, toglie di mezzo un nemico forte']], live: [['vivo', .65, 'ti tiene in piedi mentre spari']],
};
// Quanto rende davvero un'arma pesante su un boss, per tipo: una mitragliatrice ripulisce, non chiude una fase. Conoscenza di gioco.
const HEAVY = { 8: .45, 10: .9, 18: .8, 22: .8, 23: .85, 31: .8, 33: .4 };
const CLOSE = [7, 18]; // fucile a pompa e spada: si usano addosso al nemico
// Un frammento ritocca, non regge un momento da solo.
const SIZE = { fragment: .5, aspect: .85, class: .85, manuf: .5 };
const GRADE = { S: .12, A: .08, B: .04, C: 0, D: -.06, E: -.1, F: -.16 };

/** raw: { id, kind, name, icon, text, el, kws, … }. Ne esce il pezzo con le sue note: { momento: { v, why: [] } }. */
export function makePiece(raw) {
  const text = raw.text || '', kws = honest(raw.kws || readKws(text), text), notes = {};
  const add = (m, v, why) => { const n = (notes[m] ||= { v: 0, why: [] }); n.v = Math.max(n.v, v) + Math.min(n.v, v) * .12; if (why && !n.why.includes(why)) n.why.push(why); };
  const gen = kws.filter(k => k.roles.includes('genera')).map(k => k.id), use = kws.filter(k => k.roles.includes('sfrutta') && k.id !== 'cura' && k.id !== 'sfere' && !gen.includes(k.id)).map(k => k.id);
  const label = Object.fromEntries(kws.map(k => [k.id, k.label]));
  const p = { ...raw, text, gen, use, label, notes, mul: 1 };
  if (raw.kind === 'arma') {
    const roles = rolesOf(raw);
    for (const r of roles) for (const [m, v, why] of ROLE[r] || []) { const h = r === 'boss' && m === 'boss' ? HEAVY[raw.sub] ?? v : v; add(m, h, h < .5 && m === 'boss' ? 'sul boss fa quello che può: è un\'arma da gruppi' : why); }
    if (raw.ammo === 1 && !roles.length) { add('gruppi', .4, 'usa munizioni primarie: spara sempre'); }
    if (raw.stops) add(`c${raw.stops}`, raw.ammo === 3 ? .55 : .9, `il suo telaio ferma i campioni ${CHAMP[raw.stops]}${raw.ammo === 3 ? ', ma spende munizioni pesanti' : ''}`);
    for (const k of raw.perks || []) for (const [m, v] of readText(k.text, 'arma')) add(m, v * .4, `${k.name}: ${clean(k.text)}`);
    p.mul = 1 + Math.min(.22, (raw.use || 0) * .015) + (GRADE[raw.grade] || 0) - Math.min(.15, (raw.behind || 0) / 400);
  } else {
    if (raw.kind === 'super') {
      if (BURST.test(raw.name)) { add('boss', .9, 'scarica tutti i danni in pochi istanti'); add('forti', .3, 'cancella un nemico forte'); }
      else if (HELP.test(raw.name)) { add('prepara', .8, 'prepara la finestra danni per te e per la squadra'); add('vivo', .45, 'crea un punto sicuro'); }
      else { add('gruppi', .65, 'resta attiva a lungo: spazza la stanza'); add('boss', .35, 'sul boss rende meno di una super a colpo secco'); }
    }
    if (raw.kind === 'grenade') { add('gruppi', .35, 'colpisce più nemici insieme'); add('forti', .15); }
    if (raw.kind === 'melee') { add('forti', .3, 'un colpo forte da vicino'); add('gruppi', .15); }
    if (raw.kind === 'class' && /barrier|barricat|scudo|riparo/i.test(`${raw.name} ${text}`)) add('vivo', .45, 'ti dà un riparo');
    for (const [m, v, why] of readText(text, raw.kind)) add(m, v * (raw.kind === 'exotic' ? 1.3 : .8), why);
  }
  for (const id of gen) for (const [m, v] of FX[id] || []) add(m, v * (raw.kind === 'arma' ? .7 : 1), STUNS[m] ? `${label[id]}: ${STUNS[m]} (regola generale del gioco)` : `${label[id]}: ${EFFECT[id]?.[0] || ''}`);
  for (const n of Object.values(notes)) n.v = Math.min(.95, n.v * p.mul * (SIZE[raw.kind] || 1));
  // Vuole un certo tipo o elemento di arma? "nowhere" è un'arma che non esiste.
  p.picky = raw.kind !== 'arma' && !!text && !!idlePerk({ description: text }, [{ sub: -1, element: 'nowhere' }]);
  p.fits = new Map();
  return p;
}
const fitsGun = (p, g) => { if (!p.fits.has(g.id)) p.fits.set(g.id, !idlePerk({ description: p.text }, [g])); return p.fits.get(g.id); };

/** Perché un pezzo resta muto in questa build: '' se suona. */
export function silent(p, all) {
  if (p.named?.length && !all.some(x => p.named.includes(x.name))) return `Parla di ${p.named.slice(0, 2).join(' o ')}: qui non c'è.`;
  if (p.picky && !all.some(x => x.kind === 'arma' && fitsGun(p, x))) return 'Parla di un tipo di arma che qui non porti.';
  if (p.use.length && !p.gen.length && !p.use.some(id => all.some(x => x !== p && x.gen.includes(id)))) return `Le serve ${p.use.slice(0, 2).map(i => p.label[i]).join(' o ')}, che qui nessuno crea.`;
  return '';
}

// ---------- la prova: quanto regge ogni momento ----------

const STYLE = { armi: ['arma'], granate: ['grenade'], corpo: ['melee'], super: ['super'] }, WORD = { granate: /granat/i, corpo: /corpo a corpo/i, super: /\bsuper\b/i };
export const list = (b) => [b.exotic, b.kinetic, b.energy, b.power, b.super, b.melee, b.grenade, b.class, ...(b.aspects || []), ...(b.fragments || [])].filter(Boolean);
const likes = (p, style) => !style ? 1 : STYLE[style].includes(p.kind) ? 1.3 : WORD[style]?.test(p.text) && p.kind !== 'arma' ? 1.2 : 1;

// Energia e munizioni arrivano a piccoli pezzi: lì il pieno si raggiunge con note più basse.
const SCALE = { ripresa: 1.02, prepara: 1.3 };
/** Sotto LOW il momento è scoperto, sopra HIGH è saldo. */
export const LOW = .4, HIGH = .68;
/** { total, by: { momento: 0…1 }, off: Map pezzo muto → perché }. mute: i pezzi zittiti per prova. */
export function play(b, ctx, mute = null) {
  const all = mute?.size ? list(b).filter(p => !mute.has(p.id)) : list(b), off = new Map(), by = {}, got = {};
  for (const m of ctx.moments) got[m.k] = [];
  let total = 0, ties = 0;
  for (const p of all) {
    const why = silent(p, all); if (why) off.set(p, why);
    const f = (why ? .12 : 1) * (ctx.style ? likes(p, ctx.style) : 1);
    for (const m in p.notes) got[m]?.push(p.notes[m].v * f);
    if (why) total -= p.kind === 'exotic' ? .8 : .14;
    else if (ties < 9) for (const id of p.use) if (all.some(x => x !== p && x.gen.includes(id))) { ties++; break; }
  }
  for (const m of ctx.moments) {
    const l = got[m.k].sort((x, y) => y - x), s = ((l[0] || 0) + (l[1] || 0) * .35 + (l[2] || 0) * .15 + (l[3] || 0) * .05) / (SCALE[m.k] || 1.45);
    by[m.k] = Math.min(1, s);
    total += m.weight * (Math.min(1, s) * 1.6 - (s < LOW ? .3 : 0));
  }
  total += ties * .09;
  const guns = GUNS.map(s => b[s]).filter(g => g && all.includes(g));
  // Un'arma scelta solo per i campioni ti lascia scoperto dopo; la finestra danni vuole sempre un'arma sua.
  for (const g of guns) if (g.stops && !Object.entries(g.notes).some(([m, n]) => m[0] !== 'c' && n.v >= .4)) total -= .3;
  if (guns.length && !guns.some(g => (g.notes.boss?.v || 0) >= .55)) total -= .6;
  if (guns.length && !guns.some(g => g.ammo === 2)) total -= .15;
  if (new Set(guns.map(g => g.sub)).size < guns.length) total -= .2;
  for (const g of guns) { if (ctx.solo && CLOSE.includes(g.sub)) total -= .22; if (ctx.tired?.has(g.name)) total -= .16; } // da soli, stare addosso al nemico costa caro
  return { total, by, off };
}

// ---------- la scrittura ----------

const exoticGun = (b) => GUNS.find(s => b[s]?.exotic);
export const roomFor = (aspects) => aspects.reduce((s, a) => s + (a.cap || 0), 0);

/** Riempie la sottoclasse attorno a quello che c'è: abilità, aspetti e poi frammenti, tenendo i pezzi fermi. */
function tuneKit(b, sub, ctx, locks) {
  const best = (opts, set) => { let top = null, s = -1e9; for (const o of opts) { set(o); const v = play(b, ctx).total; if (v > s) { s = v; top = o; } } if (top) set(top); };
  for (const k of KIT) if (!locks[k]) best(sub[k], (o) => { b[k] = o; });
  const held = (locks.aspects || []).filter(a => sub.aspects.includes(a)), pairs = [];
  sub.aspects.forEach((x, i) => sub.aspects.slice(i + 1).forEach(y => { if (held.every(h => h === x || h === y)) pairs.push([x, y]); }));
  // Un frammento in più vale qualcosa anche prima di averlo scelto.
  let top = null, s = -1e9; for (const o of pairs) { b.aspects = o; const v = play(b, ctx).total + roomFor(o) * .1; if (v > s) { s = v; top = o; } }
  b.aspects = top || sub.aspects.slice(0, 2);
  b.fragments = (locks.fragments || []).filter(f => sub.fragments.includes(f)).slice(0, roomFor(b.aspects));
  while (b.fragments.length < roomFor(b.aspects)) {
    const keep = b.fragments; let add = null, v0 = -1e9;
    for (const f of sub.fragments) { if (keep.includes(f)) continue; b.fragments = [...keep, f]; const v = play(b, ctx).total + (f.sum || 0) / 250; if (v > v0) { v0 = v; add = f; } }
    b.fragments = add ? [...keep, add] : keep; if (!add) break;
  }
}

function tuneGuns(b, pool, ctx, locks, full) {
  const free = GUNS.filter(s => !locks[s] && pool[s].length), lockedExotic = GUNS.some(s => locks[s]?.exotic);
  if (full) {
    const opts = GUNS.map(s => locks[s] ? [locks[s]] : pool[s].slice(0, 9)); let top = null, v0 = -1e9;
    for (const x of opts[0].length ? opts[0] : [null]) for (const y of opts[1].length ? opts[1] : [null]) for (const z of opts[2].length ? opts[2] : [null]) {
      if ((x?.exotic ? 1 : 0) + (y?.exotic ? 1 : 0) + (z?.exotic ? 1 : 0) > 1) continue;
      [b.kinetic, b.energy, b.power] = [x, y, z]; const v = play(b, ctx).total; if (v > v0) { v0 = v; top = [x, y, z]; }
    }
    if (top) [b.kinetic, b.energy, b.power] = top;
    return;
  }
  for (const s of free) { let top = b[s], v0 = -1e9; for (const g of pool[s].slice(0, 9)) { if (g.exotic && (lockedExotic || GUNS.some(o => o !== s && b[o]?.exotic))) continue; b[s] = g; const v = play(b, ctx).total; if (v > v0) { v0 = v; top = g; } } b[s] = top; }
}

/** Le armi di ogni posto, dalla più utile per questo scontro. Per nome resta la copia migliore. */
export function rankGuns(guns, ctx) {
  const worth = (g) => ctx.moments.reduce((s, m) => s + m.weight * (g.notes[m.k]?.v || 0), 0) * likes(g, ctx.style);
  return Object.fromEntries(GUNS.map(s => { const seen = new Set(); return [s, guns.filter(g => g.slot === s).map(g => [worth(g), g]).sort((a, b) => b[0] - a[0]).map(x => x[1]).filter(g => !seen.has(g.name) && seen.add(g.name))]; }));
}

/**
 * Tre stesure diverse, mai una risposta sola. locks: i pezzi fermi, { kinetic, exotic, sub, super, aspects: [], fragments: [] … }.
 * Prima un giro veloce su ogni coppia esotica + sottoclasse, poi le migliori vengono riscritte per bene.
 */
export function compose({ subs, exotics, guns }, ctx, locks = {}, count = 3) {
  const pool = rankGuns(guns, ctx), seeds = [];
  const kitLocks = [...KIT.map(k => locks[k]), ...(locks.aspects || []), ...(locks.fragments || [])].filter(Boolean);
  const okSub = (s) => locks.sub ? s === locks.sub : kitLocks.every(p => KIT.some(k => s[k].includes(p)) || s.aspects.includes(p) || s.fragments.includes(p));
  for (const sub of subs.filter(okSub)) for (const exotic of locks.exotic ? [locks.exotic] : exotics.length ? exotics : [null]) {
    if (exotic && !locks.exotic && !worksIn(exotic, sub)) continue;
    const b = { sub, exotic, aspects: [], fragments: [] };
    for (const s of GUNS) b[s] = locks[s] || pool[s].find(g => !g.exotic) || null;
    for (const k of KIT) b[k] = locks[k] || sub[k][0];
    for (const k of KIT) if (!locks[k] && exotic?.named?.length) b[k] = sub[k].find(p => exotic.named.includes(p.name)) || b[k];
    tuneKit(b, sub, ctx, locks); tuneGuns(b, pool, ctx, locks, false);
    seeds.push([play(b, ctx).total, b]);
  }
  seeds.sort((x, y) => y[0] - x[0]);
  const per = new Map(), short = seeds.filter(([, b]) => { const n = per.get(b.exotic) || 0; per.set(b.exotic, n + 1); return n < 2; }).slice(0, 14);
  const done = short.map(([, b]) => { tuneGuns(b, pool, ctx, locks, true); tuneKit(b, b.sub, ctx, locks); tuneGuns(b, pool, ctx, locks, true); return { b, ...play(b, ctx) }; }).sort((x, y) => y.total - x.total);
  const out = [];
  const far = (x, y) => (x.b.exotic !== y.b.exotic) + (x.b.sub !== y.b.sub) + (x.b[exoticGun(x.b)]?.name !== y.b[exoticGun(y.b)]?.name);
  for (const need of [2, 1]) for (const d of done) if (out.length < count && !out.includes(d) && out.every(o => far(o, d) >= need)) {
    // Le stesure dopo la prima cercano altre armi: se rendono quasi uguale, meglio una strada diversa.
    if (out.length) { const t = { ...ctx, tired: new Set(out.flatMap(o => GUNS.map(s => o.b[s]?.name))) }; tuneGuns(d.b, pool, t, locks, true); Object.assign(d, play(d.b, ctx)); }
    out.push(d);
  }
  return out;
}
/** L'esotica ha senso con questa sottoclasse? */
export function worksIn(x, sub) {
  if (x.named?.length && ![...KIT.flatMap(k => sub[k]), ...sub.aspects].some(p => x.named.includes(p.name))) return false;
  return !readPerk(x.text, { elements: sub.elements, prism: sub.prism }).dead;
}

// ---------- cambiare un pezzo ----------

const put = (b, slot, i, p) => { const n = { ...b, aspects: [...b.aspects], fragments: [...b.fragments] }; if (slot === 'aspects' || slot === 'fragments') n[slot][i] = p; else n[slot] = p; return n; };
/** Metti p al posto indicato. Se così le esotiche diventano due, l'altra lascia il posto alla migliore leggendaria. */
export function swap(b, slot, i, p, ctx, data) {
  const n = put(b, slot, i, p);
  if (p.kind === 'arma' && p.exotic) for (const s of GUNS) if (s !== slot && n[s]?.exotic) {
    n[s] = null; let top = null, v0 = -1e9; for (const g of rankGuns(data.guns, ctx)[s].filter(g => !g.exotic).slice(0, 9)) { n[s] = g; const v = play(n, ctx).total; if (v > v0) { v0 = v; top = g; } } n[s] = top;
  }
  if (slot === 'aspects') n.fragments = n.fragments.slice(0, roomFor(n.aspects));
  return n;
}
const optionsFor = (b, slot, data, ctx) => GUNS.includes(slot) ? rankGuns(data.guns, ctx)[slot] : slot === 'exotic' ? data.exotics.filter(x => worksIn(x, b.sub)) : (b.sub[slot] || []).filter(p => !Array.isArray(b[slot]) || !b[slot].includes(p));
/** I cambi possibili, dal migliore: { p, build, gain, up: [momenti], down: [momenti], also: arma cambiata di conseguenza }. */
export function swaps(b, slot, i, data, ctx) {
  const now = play(b, ctx), old = Array.isArray(b[slot]) ? b[slot][i] : b[slot];
  return optionsFor(b, slot, data, ctx).filter(p => p !== old && p.name !== old?.name).map(p => {
    const build = swap(b, slot, i, p, ctx, data), r = play(build, ctx), d = ctx.moments.map(m => [m, r.by[m.k] - now.by[m.k]]);
    return { p, build, slot, i, old, gain: r.total - now.total, by: r.by, up: d.filter(x => x[1] > .04).sort((x, y) => y[1] - x[1]).map(x => x[0]), down: d.filter(x => x[1] < -.04).sort((x, y) => x[1] - y[1]).map(x => x[0]),
      also: GUNS.find(s => s !== slot && build[s] !== b[s]), off: r.off.get(p) || '' };
  }).sort((x, y) => y.gain - x.gain);
}
/** Per un momento debole: i cambi che lo rinforzano di più perdendo di meno altrove, uno per posto. */
export function fill(b, k, data, ctx, locked = () => false) {
  const now = play(b, ctx), out = [];
  for (const slot of [...GUNS, 'exotic', ...KIT, 'aspects', 'fragments']) for (let i = 0; i < (Array.isArray(b[slot]) ? b[slot].length : 1); i++) {
    if (locked(Array.isArray(b[slot]) ? b[slot][i] : b[slot])) continue;
    const best = swaps(b, slot, i, data, ctx).map(s => ({ ...s, lift: s.by[k] - now.by[k] })).filter(s => s.lift > .015).sort((x, y) => (y.lift + y.gain * .6) - (x.lift + x.gain * .6))[0];
    if (best) out.push({ ...best, bit: best.lift <= .04 });
  }
  const seen = new Set();
  return out.sort((x, y) => (y.lift + y.gain * .6) - (x.lift + x.gain * .6)).filter(s => !seen.has(s.p.id) && seen.add(s.p.id)).slice(0, 3);
}
/** Con chi lavora un pezzo: { from: chi gli dà quello che usa, to: chi usa quello che crea }. */
export function bonds(p, b) {
  const all = list(b).filter(x => x !== p), out = [];
  for (const id of p.use) for (const x of all) if (x.gen.includes(id)) out.push({ dir: 'da', who: x, what: p.label[id] });
  for (const id of p.gen) for (const x of all) if (x.use.includes(id)) out.push({ dir: 'a', who: x, what: p.label[id] });
  if (p.named?.length) for (const x of all) if (p.named.includes(x.name)) out.push({ dir: 'da', who: x, what: 'la nomina nel suo effetto' });
  return out;
}

// ---------- il manufatto, per ultimo ----------

/** Il manufatto che aggiunge di più a questa build, con sette caratteristiche che ci stanno: { id, name, icon, picks: [pezzo], score }. */
export function pickArtifact(artifacts, b, ctx) {
  const all = list(b);
  return artifacts.map(a => {
    const perks = a.tiers.flatMap(t => t.perks.map(p => makePiece({ id: p.hash, kind: 'manuf', name: p.name, icon: p.icon, text: p.description, grade: t.grade })));
    const rated = perks.map(p => ({ p, v: silent(p, [...all, p]) ? 0 : ctx.moments.reduce((s, m) => s + m.weight * (p.notes[m.k]?.v || 0), 0) + p.use.filter(id => all.some(x => x.gen.includes(id))).length * .3 + (p.picky ? .25 : 0) })).filter(x => x.v > 0).sort((x, y) => y.v - x.v);
    const picks = []; for (const x of rated) if (artFits([...picks, x].map(y => y.p.artGrade || y.p.grade))) picks.push(x);
    return { id: a.id, name: a.name, icon: a.icon, picks: picks.map(x => x.p), score: picks.reduce((s, x) => s + x.v, 0) };
  }).sort((x, y) => y.score - x.score)[0] || null;
}
