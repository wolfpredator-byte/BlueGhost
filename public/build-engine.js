// Il motore del nuovo Builder. Prende una build vista da qualcun altro e risponde a tre domande: che cosa la fa girare, quale delle tue
// armi può stare al posto di ciascuna senza spegnere niente, che cosa va caricato prima dei danni.
// Ragiona sui testi ufficiali italiani (perk-needs.js): dove il testo non basta, lo dice. Niente pagina qui dentro: si prova anche con Node.
import { readPerk, honest } from './perk-needs.js';
import { idlePerk, elementsIn } from './build-rules.js';
import { flowsOf, rateFlows } from './perk-flows.js';

const AMMO_NAME = { 1: 'primarie', 2: 'speciali', 3: 'pesanti' };
const CHAMPION = { 1: 'barriera', 2: 'sovraccarichi', 3: 'inarrestabili' };
const ELEMENT_NAME = { cinetica: 'cinetica', arco: 'ad arco', solare: 'solare', vuoto: 'da vuoto', stasi: 'da stasi', telascura: 'da telascura' };
export const elementName = (e) => ELEMENT_NAME[e] || e || '';
const MOD_FOR_GUN = /^(assorbimento|combo assorbimento|puntamento|caricatore|destrezza|anti-sussulto|fondina|picco|saccheggiatore)\b/i;

/** I pezzi che restano fermi quando cambi un'arma. build: quello che torna da api/dim. kw: { hash: parole chiave }. */
export function partsOf(build, kw = {}) {
  const part = (kind, p, text) => ({ kind, id: p.hash, name: p.name, icon: p.icon, text, kws: honest(kw[p.hash] || [], text), flows: flowsOf(text) });
  const exo = build.armor.find(a => a.exotic);
  return [...(build.subclass?.plugs || []).map(p => part('sotto', p, p.text)), ...(exo ? [part('eso', exo, exo.effect.map(e => e.text).join(' '))] : []),
    ...(build.artifact?.plugs || []).filter(p => p.text).map(p => part('manuf', p, p.text)),
    ...[...new Map(build.mods.filter(m => MOD_FOR_GUN.test(m.name)).map(m => [m.name, m])).values()].map(m => ({ ...part('mod', m, m.text), wants: elementsIn(m.name.toLowerCase()) }))];
}

/** Gli elementi della sottoclasse, letti da aspetti e frammenti. */
export function kitOf(build, elementsOfPlug) {
  const els = [...new Set((build.subclass?.plugs || []).map(elementsOfPlug).filter(Boolean))];
  return { elements: els, prism: els.length > 1 };
}

const gunText = (g) => [...(g.effect || []).map(e => e.text), ...(g.perks || []).map(p => p.text || '')].join(' ');
const asPart = (g, kw) => ({ name: g.name, kws: honest([...(kw[g.hash] || []), ...(g.perks || []).flatMap(p => kw[p.hash] || [])], gunText(g)), flows: flowsOf(gunText(g)) });

/** Che cosa di un pezzo funziona con queste armi: le frasi vive e l'arma che lo accende. */
function alive(part, guns, ctx) {
  if (part.kind === 'mod') { const by = part.wants.length ? guns.find(g => part.wants.includes(g.element)) : null; return { live: part.wants.length && !by ? '' : part.name, by: by ? [by.key] : [], why: `vuole un'arma ${part.wants.map(elementName).join(' o ')}` }; }
  const idle = idlePerk({ description: part.text }, guns);
  if (idle) return { live: '', by: [], why: idle };
  const others = [...ctx.parts.filter(p => p !== part), ...guns.map(g => asPart(g, ctx.kw))];
  const named = guns.map(g => ({ ...g, name: g.key })), r = readPerk(part.text, { elements: ctx.elements, prism: ctx.prism, weapons: named, others });
  const by = r.by.filter(x => x !== 'sub');
  // Il tipo di arma ("lanciagranate", "falcione") non passa da readPerk: si vede togliendola.
  for (const g of guns) if (!by.includes(g.key) && guns.length > 1 && idlePerk({ description: part.text }, guns.filter(o => o !== g))) by.push(g.key);
  return { live: r.dead ? '' : r.live, by, why: r.lack || '' };
}

/** Per ogni arma, i pezzi della build che si accendono grazie a lei: è il lavoro che un'altra arma dovrebbe saper fare. */
export function jobs(guns, ctx) {
  const out = new Map(guns.map(g => [g.key, []]));
  for (const p of ctx.parts) for (const k of alive(p, guns, ctx).by) out.get(k)?.push(p);
  return out;
}

/** Che cosa si spegne passando da un gruppo di armi a un altro: [{ name, why, partly }]. */
export function lost(before, after, ctx) {
  const out = [];
  for (const p of ctx.parts) { const a = alive(p, before, ctx), b = alive(p, after, ctx);
    if (a.live && !b.live) out.push({ name: p.name, kind: p.kind, why: b.why }); else if (a.live.length > b.live.length + 12) out.push({ name: p.name, kind: p.kind, why: b.why, partly: true }); }
  return out;
}

/** I perk di una copia che parlano con la build. */
export function perkFit(gun, ctx) {
  const why = []; let score = 0;
  for (const p of gun.perks || []) { if (!p.text) continue;
    const r = readPerk(p.text, { elements: ctx.elements, prism: ctx.prism, weapons: [gun], others: ctx.parts });
    if (r.dead) { score -= 2; why.push(['no', `${p.name}: qui non si attiva, ${r.lack}`]); continue; }
    const f = rateFlows(flowsOf(p.text), { others: ctx.parts }), kws = honest(ctx.kw[p.hash] || [], p.text);
    const used = kws.filter(k => k.roles.includes('genera')).map(k => [k, ctx.parts.find(o => o.kws.some(x => x.id === k.id && x.roles.includes('sfrutta')))]).find(([, o]) => o);
    if (used) { score += 5; why.push(['si', `${p.name}: crea ${used[0].label}, che ${used[1].name} usa`]); }
    else if (f.score > 0 && f.why[0]?.[0] === 'si') { score += Math.min(8, f.score); why.push(['si', `${p.name}: ${f.why[0][1][0].toLowerCase()}${f.why[0][1].slice(1)}`]); }
  }
  return { score, why };
}

/**
 * Le tue armi al posto di una della build, dalla più adatta. target: l'arma originale; rest: le altre due; pool: le tue.
 * Prima viene quello che non spegne niente, poi quello che fa lo stesso lavoro, poi perk e potere.
 */
export function stands(target, rest, pool, ctx, top = 0) {
  const before = [target, ...rest], work = jobs(before, ctx).get(target.key) || [], exoticTaken = rest.some(g => g.exotic);
  const list = pool.filter(g => g.slot === target.slot && !(g.exotic && exoticTaken) && !rest.some(o => o.name === g.name)).map(g => {
    const same = g.name === target.name, out = lost(before, [g, ...rest], ctx), why = [], fit = perkFit(g, ctx);
    let score = -out.reduce((a, x) => a + (x.partly ? 5 : 12), 0) + fit.score;
    if (same) { score += 40; }
    else {
      if (work.length && !out.length) why.push(['si', `Accende ancora ${work.slice(0, 3).map(p => p.name).join(', ')}`]);
      if (g.type === target.type) { score += 6; why.push(['si', 'Stesso tipo di arma']); }
      if (g.element === target.element) { score += 4; if (!work.length) why.push(['info', `Stesso elemento: ${elementName(g.element)}`]); }
      if (g.ammo === target.ammo) score += 8; else { score -= 8; why.push(['no', `Usa munizioni ${AMMO_NAME[g.ammo]}, l'originale ${AMMO_NAME[target.ammo]}`]); }
      if (g.frame && g.frame === target.frame) { score += 4; why.push(['si', `Stesso telaio: ${g.frame}`]); }
      if (target.stops && g.stops !== target.stops && !rest.some(o => o.stops === target.stops)) { score -= 3; why.push(['no', `Non fermi più i campioni ${CHAMPION[target.stops]}`]); }
      if (target.exotic) { score -= 10; why.push(['no', `Perdi l'effetto di ${target.name}`]); }
    }
    for (const x of out) why.push(['no', `${x.partly ? 'Si spegne in parte' : 'Si spegne'} ${x.name}${x.why ? `: ${x.why}` : ''}`]);
    why.push(...fit.why);
    const gap = top - (g.power || 0);
    if (top && gap >= 10) { score -= Math.min(10, gap / 20); why.push(['no', `Potere ${g.power}, puoi arrivare a ${top}: prima va infusa`]); }
    return { gun: g, same, lost: out, why, score: score + ({ S: 4, A: 3, B: 1 }[g.grade] || 0) + (g.tier || 0) * 0.4 };
  }).sort((a, b) => b.score - a.score);
  return { work, list };
}

/** Gli effetti che passano da un pezzo all'altro: chi li crea, chi li usa. Quelli che nessuno crea sono buchi. */
export function effects(guns, ctx) {
  const by = new Map(), all = [...ctx.parts.filter(p => p.kind !== 'mod'), ...guns.map(g => asPart(g, ctx.kw))];
  for (const p of all) for (const k of p.kws) { const x = by.get(k.id) || { id: k.id, label: k.label, from: [], to: [] }; if (k.roles.includes('genera')) x.from.push(p.name); if (k.roles.includes('sfrutta')) x.to.push(p.name); by.set(k.id, x); }
  return [...by.values()].filter(x => x.to.length && (x.from.some(f => x.to.some(t => t !== f)) || !x.from.length && x.id !== 'sfere')).sort((a, b) => b.from.length * b.to.length - a.from.length * a.to.length);
}

// Una frase che promette più danni solo a una condizione: va preparata prima.
const MORE = /(?:aument\p{L}*|più|bonus|potenzia\p{L}*|migliora\p{L}*|incremento)[^.]{0,140}dann[oi]|dann[oi] (?:aumentati|bonus)|drasticamente più deboli|indebol/iu, IF = /accumul|mentre |quando |dopo |attivare|colpi di grazia|sconfigg|impulso/i;
const LASTS = /super[^.]{0,60}(?:consum\p{L}* più lentamente|dur\p{L}* (?:di più|aumentat|maggiore))|dur\p{L}*[^.]{0,30}super/iu;
/** Che cosa caricare prima dei danni (when: 'prima') e che cosa fare durante ('durante'), con la frase del gioco che lo dice. */
export function prepare(guns, ctx) {
  const say = (name, text) => text.split(/(?<=[.!?])\s+|\n+/).filter(s => (LASTS.test(s) || MORE.test(s) && IF.test(s)) && !/infliggono meno danni|resistenza ai danni/i.test(s)).slice(0, 2).map(s => ({ name, when: LASTS.test(s) ? 'durante' : 'prima', text: s.replace(/\[[^\]]*\]\s*:?\s?/g, '').trim(), stacks: /accumul/i.test(text), kill: /colpi di grazia|sconfigg|uccision/i.test(s) }));
  return [...ctx.parts.filter(p => p.kind !== 'mod').flatMap(p => say(p.name, p.text)), ...guns.flatMap(g => say(g.name, (g.effect || []).map(e => e.text).join(' ')))];
}

/** I bonus dei set accesi da questi pezzi. */
export function setBonuses(armor, sets) {
  const n = new Map(); for (const a of armor) if (a.set && sets[a.set]) n.set(a.set, (n.get(a.set) || 0) + 1);
  return [...n].flatMap(([h, k]) => sets[h].perks.filter(p => p.n <= k).map(p => ({ set: sets[h].name, ...p })));
}
