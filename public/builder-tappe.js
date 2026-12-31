// Le ultime tappe della conversazione (builder-chat.js): statistiche e armature, poi le mod, poi il manufatto, infine il controllo.
// L'ordine non è un caso: mod e manufatto potenziano una build che c'è già, e le mod spendono l'energia lasciata dalle statistiche.
// Ogni funzione riceve la build (B) e torna i messaggi dello Spettro; le scelte stanno nell'indirizzo.
import { goals, reviewBuild, suggestMods, artFits, SETS, NEEDS } from './build-rules.js';
import { rateBonus, rateArt, fillArt, lackCost, modTrouble } from './guide-rules.js';
import { prepare } from './build-engine.js';
import { asPiece, explain, whyHtml } from './build-why.js';
import { ABILITY } from './perk-flows.js';
import { pieceGoal } from './guide-rules.js';

import { verdict } from './build-verdict.js';
export const SLOT5 = ['helmet', 'arms', 'chest', 'legs', 'classItem'];
export const PIECE = { helmet: 'Casco', arms: 'Guanti', chest: 'Corazza', legs: 'Gambali', classItem: 'Oggetto di classe' };
const STATS = ['Armi', 'Salute', 'Classe', 'Granata', 'Super', 'Corpo a corpo'];
const STYLE = { i: ['Le armi prima di tutto', 'Spari di continuo e l\'abilità di classe torna spesso.'], d: ['Armi e super', 'Per chi scarica la super sul boss.'], g: ['Granate', 'La granata torna di continuo.'], p: ['Corpo a corpo', 'Il corpo a corpo torna di continuo.'] };
// Che cosa fa ogni statistica, in breve, dalle descrizioni del gioco.
const DOES = ['armi che ricaricano prima e fanno più danni', 'più salute da ogni sfera raccolta', 'l\'abilità di classe torna prima', 'la granata torna prima', 'più energia per la super', 'il corpo a corpo torna prima'];
const memo = new Map(), once = (key, make) => { if (!memo.has(key)) { if (memo.size > 40) memo.clear(); memo.set(key, make()); } return memo.get(key); };

export const goalOf = (st) => goals(st, st === 'd' ? 'c' : '');
// Gli obiettivi scelti a mano nella pagina del personaggio valgono finché non si cambia stile.
export const goalIn = (B) => B.goal?.st === (B.st || 'i') ? B.goal : goalOf(B.st || 'i');
/** Lo stile che la build chiede già da sola, letto da quello che i pezzi ridanno e usano. */
function wants(B) {
  const n = (k) => B.have.reduce((a, p) => a + p.flows.filter(f => f.to === k || f.from === k).length, 0), g = n('grenade'), m = n('melee'), s = n('super'), top = Math.max(g, m, s);
  const who = (k) => { const l = [...new Set(B.have.filter(p => p.flows.some(f => f.to === k || f.from === k)).map(p => p.name))].slice(0, 3); return `${l.join(', ')}: ${l.length > 1 ? 'lavorano' : 'lavora'} con ${ABILITY[k].the}, quindi più torna spesso e più rendono`; };
  return top < 2 ? ['i', ''] : top === g ? ['g', who('grenade')] : top === m ? ['p', who('melee')] : ['d', who('super')];
}
export const setsOn = (B, pieces) => { const n = new Map(); for (const p of pieces) if (p.set && B.data.sets[p.set.hash]) n.set(String(p.set.hash), (n.get(String(p.set.hash)) || 0) + 1); return [...n].flatMap(([h, k]) => B.data.sets[h].perks.filter(b => b.n <= k).map(b => ({ h, set: B.data.sets[h].name, ...b }))); };

function kits(B) {
  const { t, order } = goalIn(B), exo = B.exo && B.armor.some(p => p.name === B.exo.name) ? B.exo.name : null, base = { targets: t, bonus: B.bonus, exoticName: exo, noExotic: false, used: {}, tuning: B.data.tuning, order: [...order].map(Number) };
  return once(JSON.stringify([B.cls, B.st, exo, B.bonus, B.have.map(h => h.id), B.armor.length]), () => {
    const plain = B.optimizeArmor(B.armor, base); if (!plain.results.length) return { list: [], missing: plain.missing };
    const rate = (b) => rateBonus(b, { ...B.rate, targets: t }, (SETS[B.st] || []).find(([h, n]) => h === b.h && n === b.n)?.[2]);
    const dress = (r, pure) => { const on = setsOn(B, r.pieces).map(b => ({ ...b, r: rate(b) })); return { ...r, on, pure, worth: on.reduce((a, b) => a + Math.max(0, Math.min(24, b.r.score)), 0) - lackCost(r.final, t) }; };
    const slots = new Map(), exoSlot = plain.exoticSlot; for (const p of B.armor) if (p.set && p.slot !== exoSlot && B.data.sets[p.set.hash]) slots.set(String(p.set.hash), (slots.get(String(p.set.hash)) || new Set()).add(p.slot));
    const opts = [...slots].flatMap(([h, s]) => { let sum = 0; return [...B.data.sets[h].perks].sort((a, b) => a.n - b.n).filter(b => s.size >= b.n).map(b => ({ h, n: b.n, sum: sum += Math.max(0, rate({ h, ...b }).score) })); }).filter(o => o.sum > 0).sort((a, b) => b.sum - a.sum);
    const two = opts.filter(o => o.n === 2).slice(0, 3), want = [...opts.slice(0, 2).map(o => ({ [o.h]: o.n })), ...(two.length > 1 ? [{ [two[0].h]: 2, [two[1].h]: 2 }] : [])];
    const made = want.map(sets => B.optimizeArmor(B.armor, { ...base, sets }).results[0]).filter(Boolean).map(r => dress(r)), pure = dress(plain.results[0], true), seen = new Set(), id = (r) => r.pieces.map(p => p.instanceId).join();
    return { list: [...made, pure].sort((a, b) => b.worth - a.worth).filter(r => !seen.has(id(r)) && seen.add(id(r))).slice(0, 3), missing: [] };
  });
}

/** Statistiche e armature. */
export function armorStage(B, U) {
  const { esc, opt, url, ghost, me, pic } = U, [sug, whySug] = wants(B);
  const styles = `<p>Ora le armature: danno le statistiche, cioè quanto spesso torna quello che hai scelto. Su che cosa vuoi spingere?</p><div class="bn-opts">${Object.entries(STYLE).sort(([a], [b]) => (b === sug) - (a === sug)).map(([k, [n, d]]) => opt(url({ st: k, a: '', sm: '', tn: '' }), n, `${k === sug && whySug ? `<span class="si">Te la consiglio. ${esc(whySug)}.</span><br>` : ''}${esc(d)}<br>Punto a ${goalOf(k).t.map((v, i) => v ? `${STATS[i]} ${v}` : '').filter(Boolean).join(', ')}.`)).join('')}</div>`;
  if (!B.st) return ghost(styles);
  const said = me(STYLE[B.st][0] + '.'), again = `<a href="${esc(url({ st: '', a: '', sm: '', tn: '', d: '', dn: '' }))}">Cambio statistiche</a>`;
  if (!B.profile) return said + ghost(`<p>Senza accesso non posso cercare tra le tue armature. Tieni questi obiettivi e andiamo avanti.</p><p class="bn-acts">${again}</p>`);
  if (B.wear.length === 5) return said + ghost(`<p>Le armature sono scelte. Ecco che cosa ti danno.</p>${statLine(B, U)}<p class="bn-acts"><a href="${esc(url({ a: '', sm: '', tn: '' }))}">Scelgo altre armature</a>${again}</p>`);
  const { list, missing } = kits(B);
  if (!list.length) return said + ghost(`<p class="no">${missing.length ? `Ti mancano armature per: ${missing.map(s => PIECE[s].toLowerCase()).join(', ')}.` : 'Con le tue armature non trovo una combinazione.'}</p><p class="bn-acts">${again}</p>`);
  return said + ghost(`${B.exo && !B.armor.some(p => p.name === B.exo.name) ? `<p class="no">Non hai ${esc(B.exo.name)}: cerco le armature senza. Quando la trovi, rifacciamo questa tappa.</p>` : ''}<p>Con le tue armature ti propongo queste. I numeri contano già le mod da +10 alle statistiche; la tacca sulla barra è l'obiettivo.</p>
    <div class="bn-kits">${list.map((r, i) => `<article class="bn-kit"><h3>${r.pure ? 'Le statistiche migliori' : esc(r.on.map(b => `${b.set} da ${b.n}`).slice(-2).join(' e ') || `Combinazione ${i + 1}`)}</h3><p class="bn-dim">${esc(edge(r, list, goalIn(B).t))}</p>${bars(B, r.final)}${bonusOf(B, U, r.on)}${rows(B, U, r.pieces)}<p><a class="bn-go inline" href="${esc(url({ a: r.pieces.map(p => p.instanceId).join('.'), sm: r.modList.join('.'), tn: r.tuning.some(Boolean) ? r.tuning.map(h => h || 0).join('.') : '' }))}">Prendo queste</a></p></article>`).join('')}</div>
    <p class="bn-acts">${again}</p>`);
}
/** Le sei statistiche come barre: valore, obiettivo e che cosa ci guadagni. */
function bars(B, final) { const t = goalIn(B).t;
  return `<ul class="bn-bars">${final.map((v, k) => `<li class="${t[k] ? v < t[k] ? 'no' : 'si' : ''}"><span>${STATS[k]}</span><b>${v}</b><i style="--v:${Math.min(100, v / 2)}%;--t:${t[k] / 2}%" ${t[k] ? 'data-t' : ''}></i><small>${t[k] ? v < t[k] ? `mancano ${t[k] - v} a ${t[k]}: ${DOES[k]}` : `obiettivo raggiunto: ${DOES[k]}` : 'qui conta poco'}</small></li>`).join('')}</ul>`; }
/** In che cosa una combinazione è diversa dalle altre. */
function edge(r, list, t) { const other = list.find(x => x !== r); if (!other) return 'È la combinazione che si avvicina di più agli obiettivi.';
  const d = r.final.map((v, k) => [k, v - other.final[k]]).filter(([k]) => t[k]), up = d.filter(([, x]) => x > 4).sort((a, b) => b[1] - a[1])[0], down = d.filter(([, x]) => x < -4).sort((a, b) => a[1] - b[1])[0], name = other.pure ? 'le statistiche migliori' : other.on.map(b => b.set).at(-1) || 'l\'altra';
  return `Rispetto a "${name}": ${[up && `+${up[1]} ${STATS[up[0]]}`, down && `${down[1]} ${STATS[down[0]]}`].filter(Boolean).join(', ') || 'statistiche quasi uguali'}${r.on.length ? ', con il bonus del set' : ', senza bonus di set'}.`; }
/** I bonus dei set, con il motivo per cui qui valgono o no. */
function bonusOf(B, U, on) { const { esc } = U, t = goalIn(B).t; if (!on.length) return '<p class="bn-dim">Nessun bonus di set.</p>';
  return on.map(b => { const r = b.r || rateBonus(b, { ...B.rate, targets: t }), y = whyHtml(asPiece({ hash: b.h, name: b.set, description: b.description }, 'set'), B.have, esc), bad = r.why.find(([k]) => k === 'no'), fine = r.why.find(([k, x]) => k === 'si' && !/elemento della tua sottoclasse|^(?:Dà|Usa) /.test(x));
    return `<p><b>${b.n} pezzi, ${esc(b.set)}</b>: ${esc(b.description.replace(/\s+/g, ' '))}${bad ? ` <span class="no">${esc(bad[1])}.</span>` : `${fine ? ` <span class="si">${esc(fine[1])}.</span>` : ''}${y}`}</p>`; }).join(''); }
/** I cinque pezzi, uno per uno: grado, potere e statistiche. */
function rows(B, U, pieces) { const { esc, pic } = U;
  return `<ul class="bn-rows">${pieces.map(p => `<li>${pic(p)}<span><b>${esc(p.name)}</b><span class="bn-facts"><i>${PIECE[p.slot]}</i><i>Potere ${p.power || 0}</i>${p.gearTier ? `<i><span class="bn-tier" aria-hidden="true">${'◆'.repeat(p.gearTier)}${'◇'.repeat(5 - p.gearTier)}</span> Grado ${p.gearTier}</i>` : ''}${p.tierType === 6 ? '<i>Esotica</i>' : ''}</span><span class="bn-facts">${p.base.map((v, k) => v ? `<i>${STATS[k]} ${v}</i>` : '').join('')}</span></span></li>`).join('')}</ul>`; }
export function finalStats(B) { // le statistiche con i pezzi scelti, le calibrazioni e le mod da +10
  if (B.wear.length !== 5) return null;
  return B.wear.map((p, n) => { const mod = B.data.tuning[B.tn[n]], d = p.tuning?.plain && mod && B.tuneDelta(mod, p.tuning.plain); return d ? p.tuning.plain.map((x, i) => x + d[i]) : p.base; }).reduce((a, v) => a.map((x, i) => x + v[i]), [...B.bonus]).map((v, i) => Math.max(0, v + 10 * B.sm.filter(s => s === i).length));
}
const statLine = (B, U) => { const f = finalStats(B); return f ? `${bars(B, f)}${bonusOf(B, U, setsOn(B, B.wear))}${rows(B, U, B.wear)}` : ''; };

/** Quanta energia resta alle mod da combattimento in un pezzo: 3 punti sono per la mod da +10. */
export const roomOf = (B, slot) => Math.max(10, B.wear.find(p => p.slot === slot)?.energy?.capacity || 0) - (B.sm.length ? 3 : 0);
const costOf = (l) => l.reduce((a, m) => a + m.cost, 0);
const modUrl = (B, slot, list) => SLOT5.map(s => (s === slot ? list : B.mods[s]).map(m => m.hash).join('.')).join('-');
const reviewOf = (B) => ({ use: B.st || 'i', needs: B.needs, weapons: B.guns, mods: B.mods, art: B.art, parts: B.have.filter(p => p.kind !== 'arma').map(p => ({ name: p.name, type: p.type, produces: p.kws.filter(k => k.roles.includes('genera')).map(k => k.id) })), targets: goalIn(B).t });

export function modStage(B, U) {
  const { esc, opt, url, ghost, me, pic, kind } = U, any = SLOT5.some(s => B.mods[s].length), slot = SLOT5.find(s => kind === `mod-${s}`);
  const names = suggestMods({ use: B.st || 'i', needs: B.st === 'd' ? 'c' : B.needs, weapons: B.guns, cls: B.cls, element: B.prism ? '' : B.elements[0] });
  const idea = Object.fromEntries(SLOT5.map(s => { const out = []; for (const n of names[s] || []) { const m = B.data.mods[s].find(x => x.name === n); if (m && out.length < 3 && costOf([...out, m]) <= roomOf(B, s)) out.push(m); } return [s, out]; }));
  if (slot) {
    const on = B.mods[slot], left = roomOf(B, slot) - costOf(on), build = reviewOf(B), list = B.data.mods[slot].map(m => ({ m, bad: modTrouble(slot, m.name, build), good: idea[slot].some(x => x.name === m.name), full: on.length >= 3 || m.cost > left })).sort((a, b) => !!a.bad - !!b.bad || a.full - b.full || b.good - a.good || a.m.name.localeCompare(b.m.name));
    return me(`${PIECE[slot]}: scelgo io.`) + ghost(`<p>${on.length ? `Montate: ${on.map(m => esc(m.name)).join(', ')}. ` : ''}Ti restano ${3 - on.length} ${3 - on.length === 1 ? 'posto' : 'posti'} e ${left} di energia${B.sm.length ? ', tolti i 3 per la mod da +10 alle statistiche' : ''}.</p>
      ${on.length ? `<div class="bn-opts">${on.map((m, i) => opt(url({ k: kind, d: modUrl(B, slot, on.filter((_, n) => n !== i)) }), `${pic(m)}Togli ${esc(m.name)}`, `Libera ${m.cost} di energia`)).join('')}</div>` : ''}
      <div class="bn-opts">${list.map(({ m, bad, good, full }) => full ? `<div class="bn-opt off"><b>${pic(m)}${esc(m.name)}</b><small>Costa ${m.cost}: non ci sta più</small></div>` : opt(url({ k: kind, d: modUrl(B, slot, [...on, m]) }), `${pic(m)}${esc(m.name)}`, `Costa ${m.cost}. ${good ? '<span class="si">Te la consiglio.</span> ' : ''}${bad ? `<span class="no">${esc(bad)}</span>` : esc(m.description)}`)).join('')}</div><p class="bn-acts"><a href="${esc(url({}))}">Torno ai cinque pezzi</a></p>`);
  }
  const d = SLOT5.map(s => idea[s].map(m => m.hash).join('.')).join('-');
  return ghost(`<p>La build c'è: ora la potenziamo con le mod.${B.sm.length ? ` Le mod da +10 le ho già messe da parte: ${Object.entries(B.sm.reduce((a, i) => ({ ...a, [i]: (a[i] || 0) + 1 }), {})).map(([i, n]) => `${n} su ${STATS[i]}`).join(', ')}.` : ''}</p>
    <div class="bn-opts">${JSON.stringify(idea) === JSON.stringify(B.mods) ? '' : opt(url({ d }), any ? 'Rimetti quelle consigliate' : 'Metti quelle consigliate', 'Una per ogni bisogno della build. Poi le cambi una per una.')}
    ${SLOT5.map(s => opt(url({ k: `mod-${s}` }), PIECE[s], `<span class="bn-y"><b>Obiettivo</b> ${esc(pieceGoal(s, B.st || 'i', B.st === 'd' ? 'c' : B.needs))}.</span>` + (B.mods[s].length ? `${B.mods[s].map(m => esc(m.name)).join(', ')}<br>Energia ${costOf(B.mods[s])} su ${roomOf(B, s)}` : `Vuoto. Consigliate: ${idea[s].map(m => esc(m.name)).join(', ') || 'nessuna'}`))).join('')}</div>`);
}

export function artStage(B, U) {
  const { esc, opt, url, ghost, me, pic, kind, turn } = U;
  const all = once(JSON.stringify(['art', B.cls, B.st, B.sub, B.have.map(h => h.id), B.brief?.hash]), () => B.data.artifacts.map(A => ({ A, f: fillArt(A, B.rate) })).sort((a, b) => b.f.score - a.f.score));
  if (!B.relic) { const from = (turn * 4) % all.length; return ghost(`<p>Ultimo pezzo: il manufatto. Che cosa vuoi che aggiunga?</p><div class="bn-opts">${all.slice(from, from + 4).map(({ A, f }) => opt(url({ z: A.id, r: f.perks.map(p => p.hash).join('.') }), `${pic(A)}${esc(A.name)}`, relicWhy(B, f, esc))).join('')}</div><p class="bn-acts"><a href="${esc(url({ n: turn + 1 }))}">Fammene vedere altri</a></p>`); }
  const perks = B.relic.tiers.flatMap(t => t.perks.map(p => ({ ...p, grade: t.grade }))), on = B.art, set = (l) => l.map(p => p.hash).join('.'), said = me(`${B.relic.name}.`);
  // "È dell'elemento della tua sottoclasse" non è un motivo: si dice con che cosa lavora e che cosa ti dà.
  const say = (p) => { const r = rateArt(p, { ...B.rate, own: B.rate.others }), bad = r.why.find(([t]) => t === 'no'), y = whyHtml(asPiece(p, 'manuf'), B.have, esc), more = r.why.find(([t, x]) => t !== 'no' && !/elemento della tua sottoclasse|^(?:Dà|Usa|Lavora con|Parla di) |Aiuta a restare|Ti tiene in vita|Riduce i danni/.test(x));
    return `${bad ? `<span class="bn-y no">${esc(bad[1])}.</span>` : ''}${y || (bad ? '' : '<span class="bn-y">Dà un vantaggio suo, non legato ai tuoi pezzi.</span>')}${more ? `<span class="bn-y">${esc(more[1])}.</span>` : ''}<span class="bn-y bn-dim">${esc(p.description)}</span>`; };
  if (kind === 'manuf') { const list = perks.filter(p => !on.some(o => o.hash === p.hash)).map(p => ({ p, r: rateArt(p, { ...B.rate, own: B.rate.others }), fit: artFits([...on, p].map(x => x.grade)) })).sort((a, b) => b.fit - a.fit || b.r.score - a.r.score);
    return said + me('Scelgo io le caratteristiche.') + ghost(`<p>Ne hai ${on.length} su 7. Ci stanno al massimo cinque dal secondo grado in su, di cui due del terzo.</p><div class="bn-opts">${list.map(({ p, fit }) => fit ? opt(url({ k: kind, r: set([...on, p]) }), `${pic(p)}${esc(p.name)}`, `Grado ${p.grade}. ${say(p)}`) : `<div class="bn-opt off"><b>${pic(p)}${esc(p.name)}</b><small>Grado ${p.grade}: togline prima un'altra</small></div>`).join('')}</div><p class="bn-acts"><a href="${esc(url({}))}">Va bene così</a></p>`); }
  return said + ghost(`<p>Ecco le ${on.length} caratteristiche. Tocca quella che non ti convince per toglierla.</p><div class="bn-opts">${on.map(p => opt(url({ r: set(on.filter(o => o !== p)) }), `${pic(p)}${esc(p.name)}`, `Grado ${p.grade}. ${say(p)}`)).join('')}</div><p class="bn-acts">${on.length < 7 ? `<a href="${esc(url({ k: 'manuf' }))}">Scelgo io le altre</a>` : ''}<a href="${esc(url({ z: '', r: '' }))}">Cambio manufatto</a></p>`);
}

/** Perché un manufatto e non un altro: le caratteristiche che si legano davvero ai tuoi pezzi. */
function relicWhy(B, f, esc) { const l = f.perks.map(p => ({ p, x: explain(asPiece(p, 'manuf'), B.have) })), tied = l.filter(({ x }) => x.how.length), rest = l.filter(({ x }) => !x.how.length && x.for.length);
  if (!tied.length && !rest.length) return 'Nessuna caratteristica parla con questa build.';
  return `<span class="bn-y">${tied.length ? `${tied.length} ${tied.length > 1 ? 'caratteristiche si legano' : 'caratteristica si lega'} ai tuoi pezzi` : 'Nessun legame diretto, ma vantaggi utili'}.</span>${[...tied, ...rest].slice(0, 2).map(({ p, x }) => `<span class="bn-y"><b>${esc(p.name)}</b>: ${esc(x.how[0]?.how || x.for[0].text)}.</span>`).join('')}`; }

/** Il parere: che cosa va, che cosa no, che cosa cambierei. Ogni cambio si applica con un tocco. */
function opinion(B, U, r) {
  const { esc, url } = U, v = verdict({ ...B, room: (s) => roomOf(B, s) }, r), li = (l) => `<ul class="bn-why">${l.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`;
  const to = (x) => url({ p: x.p.join('.'), d: SLOT5.some(s => x.mods[s].length) ? SLOT5.map(s => x.mods[s].map(m => m.hash).join('.')).join('-') : '', r: x.art.map(p => p.hash).join('.') });
  const fixed = B.have.filter(p => B.locked.has(p.id)).map(p => p.name);
  return `<section class="bn-verd"><h3>${v.center ? `Che cosa ne penso, con ${esc(v.center.name)} al centro` : 'Che cosa ne penso'}</h3>${fixed.length ? `<p class="bn-dim">Non tocco ${esc(fixed.join(', '))}${B.hero ? `: è quello che la rende la build di ${esc(B.hero.name)}` : ', come mi hai chiesto'}.</p>` : ''}
    ${v.works.length ? `<h4 class="si">Perché può funzionare</h4>${li(v.works)}` : ''}${v.fails.length ? `<h4 class="no">Dove può non funzionare</h4>${li(v.fails.slice(0, 7))}` : ''}
    ${v.play.length ? `<h4>Come la giocherei</h4><ol class="bn-play">${v.play.map(x => `<li>${esc(x)}</li>`).join('')}</ol>` : ''}
    <h4>Che cosa cambierei</h4>${v.swaps.length ? `<ul class="bn-swaps">${v.swaps.map(s => `<li><span><s>${esc(s.from)}</s> → <b>${esc(s.to)}</b><small>${esc(s.why[0].toUpperCase() + s.why.slice(1))}${/[.!?…]$/.test(s.why) ? '' : '.'}</small></span><a href="${esc(to(s))}">Cambia</a></li>`).join('')}</ul>${v.swaps.length > 1 ? `<p><a class="bn-go inline" href="${esc(to(v.all))}">Applica tutti i cambi</a></p>` : ''}` : '<p>Con i tuoi pezzi non trovo un cambio che la migliori davvero.</p>'}</section>`;
}

/** Il controllo finale: che cosa copre, che cosa non torna, che cosa caricare prima dei danni. */
export function endStage(B, U) {
  const { esc, ghost, url } = U, r = reviewBuild(reviewOf(B)), boss = prepare(B.guns, { parts: [...B.have.filter(p => p.kind !== 'arma').map(p => ({ ...p, kind: p.kind === 'armatura' ? 'eso' : 'sotto' })), ...B.art.map(p => ({ kind: 'manuf', name: p.name, text: p.description }))] }), miss = B.have.filter(p => p.exotic && B.profile && !p.owned);
  const stops = [...new Set(B.guns.map(g => g.stops).filter(Boolean))], open = (B.brief?.champions || []).filter(c => !stops.includes(c));
  const li = (l) => `<ul class="bn-why">${l.join('')}</ul>`;
  return ghost(`<p>La build è completa. L'ho riguardata tutta.</p>${opinion(B, U, r)}<h3>Quello che ti serve</h3>
    ${miss.length ? li(miss.map(p => `<li class="no">Ti manca ${esc(p.name)}: finché non la trovi, al suo posto resta quello che indossi.</li>`)) : ''}
    ${open.length ? li(open.map(c => `<li class="no">Nessuna arma ferma i campioni ${CHAMP[c]}, che qui ci sono.</li>`)) : ''}
    ${r.cover.length ? li(r.cover.map(x => `<li class="${x.by.length || x.ok ? 'si' : 'no'}">${esc(NEEDS[x.need])}: ${x.by.length ? esc(x.by.slice(0, 3).join(', ')) : 'nessuno'}</li>`)) : ''}
    ${B.guns.some(g => U.boss(g)) ? li([`<li class="si">Danni al boss: ${esc(B.guns.filter(g => U.boss(g)).map(g => g.name).join(', '))}</li>`]) : li(['<li class="no">Nessuna arma è pensata per i danni al boss</li>'])}
    ${r.checks.some(c => c.level !== 'bad') ? `<p>Piccole cose su cui ragionare:</p>${li(r.checks.filter(c => c.level !== 'bad').slice(0, 5).map(c => `<li class="${c.level === 'bad' ? 'no' : ''}">${esc(c.text)}</li>`))}` : ''}
    <h3>Il perché di ogni pezzo</h3><ul class="bn-rows">${[...B.have, ...B.art.map(p => ({ ...asPiece(p, 'manuf'), icon: p.icon }))].map(p => `<li>${U.pic(p)}<span><b>${esc(p.name)}</b><small>${whyHtml(p, B.have.filter(h => h.id !== p.id), esc) || (p.kind === 'super' ? '<span class="bn-y"><b>Ti serve per</b> i danni: è la tua super.</span>' : B.locked.has(p.id) ? '<span class="bn-y">È un pezzo che vuoi tenere.</span>' : U.boss(p) ? '<span class="bn-y"><b>Ti serve per</b> i danni al boss.</span>' : '<span class="bn-y no">Non trovo un motivo legato al resto: se non ti piace, è il primo posto da cambiare.</span>')}</small></span></li>`).join('')}</ul>
    ${boss.length ? `<p>Prima dei danni ricordati di:</p>${li(boss.slice(0, 6).map(p => `<li><b>${esc(p.name)}</b>: ${esc(p.text)}</li>`))}` : ''}
    <p><a class="bn-go inline" href="${esc(U.out)}">Apri nel Builder ed equipaggia</a></p>`);
}
export const CHAMP = { 1: 'barriera', 2: 'sovraccarichi', 3: 'inarrestabili' };
