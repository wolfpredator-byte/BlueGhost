// Il parere sulla build finita: che cosa funziona, che cosa no e che cosa cambierei, con il cambio già pronto da applicare.
// Al centro sta un'arma; i pezzi bloccati (il personaggio, o quelli che hai fissato tu) non vengono mai proposti per un cambio.
// Ogni frase esce dai testi del gioco e dalle regole di build-rules.js: nessuna intelligenza artificiale.
import { ties, uses, explain, gives, asPiece, EFFECT, clip } from './build-why.js';
import { killBonus, steps } from './build-moves.js';
import { links } from './build-links.js';
import { reviewBuild, elementsIn, artFits } from './build-rules.js';
import { rateArt } from './guide-rules.js';
import { PENALTIES } from './perk-needs.js';
import { PATHS, NAMES } from './keyword-marks.js';
import { asleep, answered, orList } from './exotic-needs.js';

const TAIL = { cinetica: ['cinetico', 'cinetica'], arco: ['ad arco', 'ad arco'], solare: ['solare', 'solare'], vuoto: ['vuoto', 'da vuoto'], stasi: ['da stasi', 'da stasi'], telascura: ['da telascura', 'da telascura'] };
const GUN_MOD = /^(Caricatore|Destrezza|Puntamento|Saccheggiatore|Assorbimento|Picco dell'arma)\b/i, CHARGE = /^(Fonte di|Picco dell'arma)/i, ORBS = /^(Assorbimento|Mano pesante|Potenza di fuoco)/i;
const and = (l) => l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} e ${l.at(-1)}`, cost = (l) => l.reduce((n, m) => n + m.cost, 0);
/** Un indirizzo del Builder del gioco (#/b) letto dalla conversazione. */
export function fromOld(q) {
  const v = (k) => q.get(k) || '', plugs = v('p').split(',').flatMap(x => (x.split(':')[1] || '').split('.')).filter(Boolean), out = new URLSearchParams();
  for (const [k, x] of Object.entries({ at: v('at'), c: v('c'), s: 'fine', sb: v('s'), p: [v('w'), v('x'), ...v('a').split('.'), ...plugs].filter(Boolean).join('.'), st: /^[igpd]$/.test(v('u')) ? v('u') : 'i', a: v('a'), sm: v('m'), tn: v('k'), d: v('d'), z: v('z'), r: v('r'), gt: /[1-9]/.test(v('t')) ? [/^[igpd]$/.test(v('u')) ? v('u') : 'i', v('t'), v('o')].join('_') : '', gb: v('b') })) if (x) out.set(k, x);
  return `#/b-nuovo?${out}`;
}

/**
 * B: la build come la legge builder-tappe.js, con in più all (il catalogo), locked (Set di id), room(slot), rateGun(p, altre), top (potere massimo).
 * Torna { center, works: [testo], fails: [testo], swaps: [{ from, to, why, p, mods, art }], all: { p, mods, art } }.
 */
export function verdict(B, review) {
  const have = B.have, guns = B.guns, center = guns.find(g => B.locked.has(g.id)) || guns.find(g => g.exotic) || guns[0] || null, works = [], fails = [], swaps = [], others = (p) => have.filter(h => h.id !== p.id);
  const art = B.art.map(p => ({ p, x: asPiece(p, 'manuf') })), maker = (id) => [...have, ...art.map(a => a.x)].filter(p => p.kws.some(k => k.id === id && k.roles.includes('genera'))), mods = Object.values(B.mods).flat();

  // ---------- che cosa funziona ----------
  // Prima quello che aiuta l'arma al centro, poi i legami tra effetti. "Ti ridà la granata, e questo parte da lì" è troppo poco per stare qui.
  const tell = (t) => `${t.how}.${t.gain ? ` ${t.gain}${/[.!?…]$/.test(t.gain) ? '' : '.'}` : ''}`, general = (t) => /Radiante, e da Radiante|indebolisce il bersaglio/.test(t.how), solid = (t) => !/parton?o? da lì|parte da lì/.test(t.how);
  if (center) for (const t of ties(center, others(center)).filter(solid).slice(0, 4)) works.push(/quest'arma/.test(t.how) ? tell(t).replace('quest\'arma', center.name) : tell(t));
  const core = t => t.gain.replace(/^[^:]{3,40}: /, '') || t.how;
  for (const h of have) if (h !== center && works.length < 4) { const t = ties(h, others(h)).filter(x => solid(x) && !(h.kind === 'arma' && general(x)))[0]; if (t && t.weight >= 6 && !works.some(w => w.includes(core(t)))) works.push(`${/questo pezzo|^Crea|^Il suo/.test(t.how) ? `${h.name}. ` : ''}${tell(t).replace('quest\'arma', h.name)}`); }
  const tied = art.filter(a => center && ties(a.x, [center]).length); if (tied.length) works.push(`Nel manufatto ${and(tied.map(a => a.p.name))} ${tied.length > 1 ? 'lavorano' : 'lavora'} proprio con ${center.name}.`);

  // ---------- che cosa non funziona ----------
  const off0 = B.exo && asleep(B.wants || [], have), here = off0 ? B.all.filter(p => p.subs?.includes(B.sub) && B.wants.some(n => n.fits(p))) : [];
  if (off0) { const where = [...(B.subNames || [])].filter(([id]) => id !== B.sub && answered(B.wants, B.all, id).length).map(([, n]) => n); fails.push(`${B.exo.name} vuole ${orList(B.wants.map(n => n.say))}, ma nella build non c'è: quella parte resta spenta.${here.length || !where.length ? '' : ` Per usarla cambia sottoclasse: ${orList(where)}.`}`); }
  const needKill = have.filter(killBonus).map(p => p.name);
  if (needKill.length) fails.push(`Quando resta solo il boss, senza nemici da sconfiggere, il bonus ai danni di ${and(needKill.slice(0, 4))} non parte.`);
  // "Scossi o accecati", "penalità ad arco": ne basta una.
  const another = (p, k) => { const t = k.proof?.sfrutta?.text; return !!t && (p.kws.some(o => o.id !== k.id && o.proof?.sfrutta?.text === t && maker(o.id).length) || /penalità (?:elemental|dell'elemento)/i.test(t) && Object.keys(PENALTIES).some(id => maker(id).length)); };
  // Innesco solare può arrivare anche accumulando Bruciatura: più lento, ma quella parte non è spenta.
  const roundabout = (id) => PATHS.filter(([, to]) => to === id).flatMap(([from]) => maker(from).map(p => [from, p]))[0], slow = new Map();
  const dead = new Map(); for (const p of have) for (const k of p.kws) if (EFFECT[k.id] && k.id !== 'sfere' && k.roles.includes('sfrutta') && uses(p, k.id) && !maker(k.id).length && !another(p, k)) if (roundabout(k.id)) slow.set(`${p.id}/${k.id}`, [p, k.id, ...roundabout(k.id)]); else dead.set(p.id, [...(dead.get(p.id) || []), k.label]);
  for (const [p, id, from, by] of slow.values()) works.push(`${p.name} usa ${NAMES[id]}: qui ci arrivi in modo indiretto, accumulando ${NAMES[from]} con ${by === p ? 'lui stesso' : by.name}. Funziona, ma parte meno spesso.`);
  for (const [id, l] of dead) { const p = have.find(h => h.id === id); fails.push(`${p.name} vuole ${and([...new Set(l)].slice(0, 3))}, ma nella build non lo crea nessuno: quella parte resta spenta.`); }
  for (const p of have) if (p.exotic && p.owned && p.power && B.top - p.power > 30) fails.push(`${p.name} è a potere ${p.power}, e ne hai a ${B.top}: serve un'infusione prima dei contenuti difficili.`);
  const elOf = (n) => /armonic/i.test(n) ? B.prism ? [] : B.elements : elementsIn(n.toLowerCase()), off = !center ? [] : mods.filter((m, i) => mods.indexOf(m) === i && GUN_MOD.test(m.name) && elOf(m.name).length && !elOf(m.name).includes(center.element));
  if (off.length) fails.push(`${and(off.map(m => m.name))}: ${off.length > 1 ? 'non valgono' : 'non vale'} per ${center.name}, che è l'arma al centro.`);
  const charged = mods.some(m => CHARGE.test(m.name)), orbs = mods.some(m => ORBS.test(m.name)) || maker('sfere').length > 0;
  if (charged && !orbs) fails.push(`Fonti e Picchi si accendono con la Carica di armatura, che arriva dalle sfere di Potere: qui non le crea nessun pezzo.${B.st === 'd' ? ' Raccoglile prima della fase danni.' : ''}`);

  // ---------- che cosa cambierei ----------
  const now = { p: have.map(h => h.id), mods: { ...B.mods }, art: B.art }, base = { ...now };
  const fits = (s, l) => l.length <= 3 && cost(l) <= B.room(s), add = (from, to, why, ch) => { swaps.push({ from, to, why, ...base, ...ch(base) }); Object.assign(now, ch(now)); };
  if (center) for (const m of off) for (const s of Object.keys(B.mods)) {
    const n = B.mods[s].filter(x => x === m).length; if (!n) continue;
    const word = m.name.match(GUN_MOD)[1], good = B.data.mods[s].find(x => (TAIL[center.element] || []).some(t => x.name.toLowerCase() === `${word} ${t}`.toLowerCase())); if (!good || B.mods[s].includes(good)) continue;
    const put = (w) => ({ mods: { ...w.mods, [s]: w.mods[s].map(x => x === m ? good : x) } }); if (!fits(s, put(base).mods[s]) || !fits(s, put(now).mods[s])) continue;
    add(`${m.name}${n > 1 ? ` ×${n}` : ''}`, `${good.name}${n > 1 ? ` ×${n}` : ''}`, `vale per ${center.name}, l'arma al centro${good.cost > m.cost ? `, e costa ${good.cost - m.cost} di energia in più` : ''}`, put);
  }
  if (charged && !orbs && center && B.st !== 'd') { const good = B.data.mods.helmet.find(x => TAIL[center.element]?.some(t => x.name.toLowerCase() === `assorbimento ${t}`)), l = now.mods.helmet, i = l.findLastIndex(m => /^Fonte/.test(m.name)), at = i >= 0 ? i : l.length;
    const put = (w) => ({ mods: { ...w.mods, helmet: Object.assign([...w.mods.helmet], { [at]: good }) } }); if (good && fits('helmet', put(now).mods.helmet)) add(l[at]?.name || 'Posto libero sul casco', good.name, `i colpi di grazia rapidi con ${center.name} creano sfere, e le sfere accendono la Carica di armatura`, put); }
  // Manufatto: esce chi non si lega a niente, entra chi lavora con l'arma al centro.
  if (B.relic) { const val = (p) => { const x = asPiece(p, 'manuf'), r = rateArt(p, { ...B.rate, own: B.rate.others }), orb = /sfer[ae] di potere/i.test(p.description); return Math.min(6, r.score) + ties(x, have).filter(solid).reduce((n, t) => n + t.weight, 0) + (center && ties(x, [center]).length ? 6 : 0) + (charged && !orbs && orb ? 8 : 0); };
    const rest = B.relic.tiers.flatMap(t => t.perks.map(p => ({ ...p, grade: t.grade }))).filter(p => !B.art.some(a => a.hash === p.hash)).map(p => [p, val(p)]).sort((a, b) => b[1] - a[1]);
    for (const [out, v] of B.art.map(p => [p, val(p)]).sort((a, b) => a[1] - b[1]).slice(0, 2)) { const i = rest.findIndex(([p, x]) => x > v + 6 && artFits([...now.art.filter(a => a !== out), p].map(a => a.grade)) && artFits([...base.art.filter(a => a !== out), p].map(a => a.grade))); if (i < 0) continue; const [p] = rest.splice(i, 1)[0], t = ties(asPiece(p, 'manuf'), have).filter(solid)[0]; if (!t) continue; // senza un legame vero non vale la pena cambiare
      add(out.name, p.name, t ? `${t.how}. ${clip(p.description.replace(/\[[^\]]*\]\s?/g, ''), 130)}` : clip(p.description.replace(/\[[^\]]*\]\s?/g, ''), 150), (w) => ({ art: w.art.map(a => a.hash === out.hash ? p : a) })); } }
  // Frammenti: si cambia solo chi non si lega a niente.
  const sum = (p, l) => l.reduce((n, h) => n + links(h, p).reduce((a, x) => a + x.weight, 0), 0), swapPiece = (out, p, why) => add(out.name, p.name, why, (w) => ({ p: w.p.map(id => id === out.id ? p.id : id) }));
  const frag = have.filter(h => h.kind === 'frammento' && !B.locked.has(h.id)).map(p => [p, sum(p, others(p))]).sort((a, b) => a[1] - b[1])[0];
  if (frag && frag[1] < 3) { const c = B.all.filter(p => p.kind === 'frammento' && p.subs.includes(B.sub) && !have.some(h => h.id === p.id)).map(p => [p, sum(p, others(frag[0])), ties(p, others(frag[0]))[0]]).filter(([, , t]) => t).sort((a, b) => b[1] - a[1])[0]; if (c && c[1] > frag[1] + 5) swapPiece(frag[0], c[0], tell(c[2]).replace(/\.$/, '')); }
  // L'armatura esotica è spenta, ma questa sottoclasse ha il pezzo che le serve: al suo posto.
  const wake = here.find(p => ['super', 'granata', 'melee'].includes(p.kind) && have.some(h => h.kind === p.kind && !B.locked.has(h.id))); if (wake) swapPiece(have.find(h => h.kind === wake.kind), wake, `fa lavorare ${B.exo.name}`);
  // La super, solo per la fase danni e solo tra le versioni della stessa: la Pistola d'oro resta la Pistola d'oro.
  const sup = have.find(h => h.kind === 'super'), family = (n) => n.split(' - ')[0];
  if (B.st === 'd' && sup && wake?.kind !== 'super' && /colpi di grazia/i.test(sup.text) && !/danni di precisione notevolmente/i.test(sup.text)) { const better = B.all.find(p => p.kind === 'super' && p !== sup && family(p.name) === family(sup.name) && p.subs.includes(B.sub) && /danni di precisione notevolmente/i.test(p.text)); fails.push(`${sup.name} rende quando uccide: contro un boss solo dà meno.`); if (better) swapPiece(sup, better, 'fa danni di precisione molto più alti su un bersaglio solo'); }
  // Armi leggendarie: si cambia solo se la tua collezione ha di meglio per questa build.
  for (const g of guns.filter(g => !g.exotic && !B.locked.has(g.id))) { const rest = guns.filter(x => x !== g), was = B.rateGun(g, rest) - (dead.has(g.id) ? 4 : 0), c = B.all.filter(p => p.kind === 'arma' && !p.exotic && p.slot === g.slot && p.name !== g.name && p.power >= B.top - 40).map(p => [p, B.rateGun(p, rest)]).sort((a, b) => b[1] - a[1])[0];
    if (c && c[1] > was + 6) { const t = ties(c[0], others(g)).filter(x => solid(x) && !general(x))[0]; if (t) swapPiece(g, c[0], tell(t).replace(/\.$/, '')); } /* senza un motivo da dire non si propone */ }
  const lone = have.filter(h => !B.locked.has(h.id) && h !== center && h.kind === 'natura' && !explain(h, others(h)).how.length && !gives(h).length); if (lone.length) fails.push(`${and(lone.map(p => p.name))}: nei testi non ${lone.length > 1 ? 'si legano' : 'si lega'} a niente di quello che porti.`);
  return { center, works, play: steps(have, center), fails: [...fails, ...review.checks.filter(c => c.level === 'bad' && !fails.some(f => f.includes(c.text.split(':')[0]))).map(c => c.text)], swaps, all: now };
}
