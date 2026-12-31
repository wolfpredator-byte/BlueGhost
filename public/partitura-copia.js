// La Partitura, copiare una build vista: la build di un creator (link DIM) diventa uno spartito, poi si ricostruisce con i pezzi posseduti
// e si vede in quali momenti la tua versione resta indietro. Niente pagina qui dentro: si prova anche con Node.
// DIM dice quali armi usare ma non i perk né le statistiche: per questo la distanza si misura alla pari, senza i perk da nessuna delle due parti.
import { makePiece, play, rankGuns, GUNS, KIT } from './partitura-engine.js';

/** Il codice in un link DIM, o scritto da solo. */
export const dimCode = (v = '') => (v.trim().match(/dim\.gg\/([a-z0-9]{5,12})(?:[/?#]|$)/i) || v.trim().match(/^([a-z0-9]{5,12})$/i) || [])[1] || '';

const plain = new WeakMap();
/** La stessa arma senza i perk della copia, il voto e il potere: resta quello che il modello fa per tutti. */
export function bare(g) {
  if (!g || g.kind !== 'arma') return g;
  if (!plain.has(g)) { const text = g.exotic ? g.perks.find(p => p.name === 'Effetto esotico')?.text || '' : ''; plain.set(g, makePiece({ id: g.id, hash: g.hash, kind: 'arma', name: g.name, slot: g.slot, sub: g.sub, ammo: g.ammo, element: g.element, el: g.element, frame: g.frame, stops: g.stops, exotic: g.exotic, text, perks: text ? [{ name: 'Effetto esotico', text }] : [] })); }
  return plain.get(g);
}
export const bareBuild = (b) => ({ ...b, ...Object.fromEntries(GUNS.map(s => [s, bare(b[s])])) });
export const measure = (b, ctx, mute = null) => play(bareBuild(b), ctx, mute);

/** La build del link come build della Partitura: { b, lost: nomi che non riconosco }. d: risposta di api/dim. */
export function readShared(d, data) {
  const sub = data.subs.find(s => s.id === String(d.subclass?.hash)); if (!sub) return null;
  const has = new Set(d.subclass.plugs.map(p => p.hash)), b = { sub, exotic: null, aspects: sub.aspects.filter(p => has.has(p.id)), fragments: sub.fragments.filter(p => has.has(p.id)) };
  const said = new Set(d.subclass.plugs.map(p => p.name));
  for (const k of KIT) b[k] = sub[k].find(p => has.has(p.id)) || sub[k].find(p => said.has(p.name)) || (sub[k].length === 1 ? sub[k][0] : null);
  for (const s of GUNS) { const w = d.weapons.find(x => x.slot === s), text = (w?.effect || []).map(e => e.text).join('\n');
    b[s] = w ? makePiece({ ...w, id: `o${w.hash}`, kind: 'arma', el: w.element, text, perks: text ? [{ name: 'Effetto esotico', text }] : [] }) : null; }
  const x = d.armor.find(a => a.exotic), text = (x?.effect || []).map(e => e.text).join('\n');
  if (x) b.exotic = makePiece({ id: `o${x.hash}`, hash: x.hash, kind: 'exotic', name: x.name, icon: x.icon, slot: x.slot, text, named: data.named(text), spirits: [] });
  return b;
}

/** Un sostituto con perk deboli o molto indietro di potere va scelto solo se non c'è di meglio. */
const WEAK = (p) => ({ F: .35, D: .2 }[p.grade] || 0) + ((p.behind || 0) > 60 ? .2 : 0);

/** Quanto un pezzo suona come un altro: 0 è identico. */
function apart(p, o, moments) {
  const x = bare(p), y = bare(o); let d = 0;
  for (const m of moments) d += Math.abs((x.notes[m.k]?.v || 0) - (y.notes[m.k]?.v || 0)) * m.weight;
  if (p.kind === 'arma') d += (p.sub === o.sub ? 0 : .3) + (p.element === o.element ? 0 : .2) + (p.ammo === o.ammo ? 0 : .3) - Math.min(.15, (p.mul - 1) * .5) + WEAK(p);
  return d + y.gen.filter(id => !x.gen.includes(id)).length * .2;
}

/**
 * La tua versione: i pezzi che hai restano quelli, per gli altri si cerca chi copre gli stessi momenti.
 * { b, swapped: Map(posto → pezzo originale), missing: [pezzi originali che non hai], free: [caselle che il creator non riempie] }.
 */
export function rebuild(orig, data, ctx) {
  const { moments } = ctx, goal = measure(orig, ctx).by, swapped = new Map(), missing = [];
  const best = (l) => [...l].sort((x, y) => (y.mul - x.mul) || (y.power || 0) - (x.power || 0))[0];
  const own = {}, opts = {}, free = [];
  for (const s of GUNS) {
    // Casella che il creator lascia libera: ci va quello che serve di più a te.
    if (!orig[s]) { free.push(s); opts[s] = rankGuns(data.guns, ctx)[s].filter(g => !g.exotic).slice(0, 8); if (!opts[s].length) opts[s] = [null]; continue; }
    own[s] = best(data.guns.filter(g => g.slot === s && g.name === orig[s].name)); if (own[s]) { opts[s] = [own[s]]; continue; }
    missing.push(orig[s]);
    const seen = new Set(); opts[s] = data.guns.filter(g => g.slot === s).map(g => [apart(g, orig[s], moments), g]).sort((x, y) => x[0] - y[0]).map(x => x[1]).filter(g => !seen.has(g.name) && seen.add(g.name));
    opts[s] = [...opts[s].filter(g => !g.exotic).slice(0, 8), ...opts[s].filter(g => g.exotic).slice(0, 4)]; if (!opts[s].length) opts[s] = [null];
  }
  let armor = [null];
  if (orig.exotic) { const mine = data.exotics.filter(x => x.name === orig.exotic.name); armor = mine.length ? mine : data.exotics; if (!mine.length) missing.push(orig.exotic); if (!armor.length) armor = [null]; }
  let top = null, v0 = -1e9;
  for (const exotic of armor) for (const x of opts.kinetic) for (const y of opts.energy) for (const z of opts.power) {
    if ([x, y, z].filter(g => g?.exotic).length > 1) continue;
    const b = { ...orig, exotic, kinetic: x, energy: y, power: z }, r = measure(b, ctx);
    let v = r.total * .15; for (const m of moments) v -= Math.max(0, goal[m.k] - r.by[m.k]) * 3 * m.weight;
    for (const s of GUNS) if (b[s] && orig[s] && !own[s]) v -= apart(b[s], orig[s], moments) * .25;
    if (v > v0) { v0 = v; top = b; }
  }
  const b = { ...(top || orig), aspects: [...orig.aspects], fragments: [...orig.fragments] };
  for (const s of ['exotic', ...GUNS]) if (orig[s] && b[s]?.name !== orig[s].name) swapped.set(s, orig[s]);
  return { b, swapped, missing, free };
}

/** La distanza momento per momento: [{ m, want, have, gap, who: pezzi dell'originale che lo reggevano e che non hai più }]. */
export function distance(orig, b, ctx, mute = null) {
  const x = measure(orig, ctx).by, y = measure(b, ctx, mute).by, names = new Set(['exotic', ...GUNS, ...KIT].map(s => b[s]?.name).concat(b.aspects.map(p => p.name), b.fragments.map(p => p.name)));
  return ctx.moments.map(m => ({ m, want: x[m.k], have: y[m.k], gap: x[m.k] - y[m.k],
    who: ['exotic', ...GUNS, ...KIT].map(s => orig[s]).concat(orig.aspects, orig.fragments).filter(p => p && !names.has(p.name) && (p.notes[m.k]?.v || 0) >= .18).sort((p, q) => q.notes[m.k].v - p.notes[m.k].v) }));
}

const STOP = { 1: 'i campioni barriera', 2: 'i campioni sovraccarichi', 3: 'i campioni inarrestabili' };
/** Che cosa faceva l'originale e il sostituto non fa: frasi brevi. Il volume di un momento può restare uguale anche perdendo un effetto. */
export function losses(o, p) {
  const x = bare(p), out = o.gen.filter(id => !x.gen.includes(id)).map(id => `non dà più ${o.label[id].toLowerCase()}`);
  if (o.kind === 'arma') {
    if (STOP[o.stops] && p.stops !== o.stops) out.push(`non ferma ${STOP[o.stops]}`);
    if (o.element !== p.element) out.push(`l'elemento è ${p.element}, non ${o.element}`);
    if (o.type !== p.type && o.sub !== p.sub) out.push('si usa in modo diverso, perché è un altro tipo di arma');
    if (o.exotic) out.push('l\'effetto esotico non si recupera');
  }
  return out;
}
