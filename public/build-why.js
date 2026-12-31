// Il perché di ogni pezzo, a parole: con che cosa si lega nella tua build e che cosa ci guadagni. "È dello stesso elemento" non è un
// motivo: il motivo è l'effetto che ne esce. Lo usano la conversazione (builder-chat.js) e le sue ultime tappe (builder-tappe.js).
// Che cosa fa ogni effetto è riscritto in breve dalle definizioni del gioco (DestinyTraitDefinition). Il modo di ragionare — prima che cosa
// chiede l'attività, poi quale pezzo risponde — viene dalla Loadout Masterclass di Aegis (vedi build-rules.js). Si prova anche con Node.
import { links, piece } from './build-links.js';
import { moves } from './build-moves.js';
import { ABILITY } from './perk-flows.js';
import { hold, plays, NAMES } from './keyword-marks.js';
import { MENTIONS, trueKws, readKws } from './perk-needs.js';
import { rolesOf, idlePerk } from './build-rules.js';

/** Che cosa ti dà ogni effetto, e per quale lavoro lo vuoi. */
export const EFFECT = {
  scossa: ['danni in più al bersaglio e fulmini a chi gli sta vicino', 'gruppi'], accecamento: ['i nemici non riescono più a sparare', 'fermo'], amplificazione: ['ti muovi più veloce e maneggi meglio le armi', ''],
  'traccia-ionica': ['raccoglierle ti ridà energia delle abilità', 'giro'], 'carica-fulmine': ['la riempi sparando e, al massimo, un\'abilità fa cadere una saetta', 'gruppi'],
  bruciatura: ['danni nel tempo che crescono a ogni carica', 'gruppi'], innesco: ['un\'ampia esplosione attorno al bersaglio', 'gruppi'], radiante: ['le tue armi fanno più danni ai combattenti', 'danni'],
  ristoro: ['recuperi salute e scudi nel tempo, anche mentre ti colpiscono', 'vivo'], cura: ['recuperi salute subito', 'vivo'], pirospirito: ['raccoglierli ti ridà energia della granata', 'giro'], 'macchia-solare': ['una zona di fuoco che brucia i nemici', 'gruppi'],
  volatile: ['il bersaglio esplode appena subisce altri danni', 'gruppi'], indebolimento: ['il bersaglio subisce più danni e si muove piano', 'danni'], soppressione: ['i nemici non possono sparare né usare abilità', 'fermo'],
  invisibilita: ['i nemici non ti vedono finché non attacchi', 'vivo'], divoramento: ['ogni colpo di grazia ti rimette in salute e dà energia della granata', 'vivo'], breccia: ['raccoglierle ti ridà energia dell\'abilità di classe', 'giro'],
  'protezione-aggiuntiva': ['una barriera che riduce i danni dei combattenti', 'vivo'], rallentamento: ['i nemici si muovono piano e le loro armi rendono meno', 'fermo'], congelamento: ['il nemico resta bloccato e, colpito ancora, si frantuma', 'fermo'],
  frantumare: ['rompere un nemico congelato fa danni a lui e a chi ha vicino', 'gruppi'], cristallo: ['congelano chi è vicino e, rotti, fanno danni ad area', 'gruppi'], 'armatura-gelo': ['subisci meno danni, sempre meno a ogni carica', 'vivo'],
  sbrogliamento: ['colpendo il bersaglio partono proiettili che cercano i nemici vicini', 'gruppi'], sospensione: ['i nemici restano appesi: non si muovono e non sparano', 'fermo'], recisione: ['i nemici fanno molti meno danni', 'vivo'],
  tessutoide: ['creature che cercano i nemici e li attaccano da sole', 'gruppi'], 'maglia-intessuta': ['subisci molti meno danni dai colpi non precisi', 'vivo'], sfere: ['raccoglierle dà energia alla super', 'giro'],
  trascendenza: ['le abilità tornano prima, le armi fanno più danni, ne subisci meno e la granata diventa quella prismatica', 'danni'],
};
/** I lavori di una build: come si chiamano e perché servono. */
export const JOB = {
  gruppi: ['Ripulire i gruppi', 'tra una meccanica e l\'altra arrivano tanti nemici insieme'], vivo: ['Restare in vita', 'se cadi, ogni altro vantaggio si perde'], danni: ['Fare più danni', 'accorcia le fasi con il boss e i nemici potenti'],
  fermo: ['Tenere fermi i nemici', 'chi è bloccato non ti spara mentre fai la meccanica'], giro: ['Riavere le abilità', 'più spesso tornano, più spesso ripartono gli effetti che le usano'],
};
const GIFT = { reload: ['ti ricarica le armi', 'danni'], weaponDamage: ['aumenta i danni delle armi', 'danni'], abilityDamage: ['aumenta i danni delle abilità', 'danni'], orbs: ['crea sfere di Potere, cioè energia per la super', 'giro'], heal: ['ti cura', 'vivo'], resist: ['ti fa subire meno danni', 'vivo'] };
const CAUSE = { orb: 'raccogli una sfera', precise: 'fai colpi precisi', finisher: 'fai una mossa finale', hurt: 'subisci danni', champion: 'stordisci un campione', weapon: 'usi le armi', sprint: 'scatti', melee: 'usi il corpo a corpo', grenade: 'usi la granata', class: 'usi l\'abilità di classe', super: 'usi la super' };

export const clean = (t = '') => t.replace(/\[[^\]]*\]\s?:?\s?/g, '').replace(/\s+/g, ' ').trim();
const said = (t = '') => t.split(/(?<=[.!?])\s+|\n+/).map(clean).filter(x => x && !/^[+-]?\d|▲|▼|\bincludono\b/.test(x)); // le righe "+10 granate" sono statistiche
/** Una caratteristica del manufatto o il bonus di un set, come pezzo. */
// La build che si sta guardando: decide quali condizioni sono soddisfatte. La fissa builder-chat.js prima di disegnare.
let scene = [];
export const setScene = (list) => { scene = list; };
export const asPiece = (p, kind) => hold(piece({ id: p.hash || p.name, kind, name: p.name, text: p.description || '' }, p.kws || withMarks(readKws(p.description || ''), p.marks)), scene);
// Dove il server ha una marcatura verificata vale quella, per il resto si legge il testo.
const withMarks = (kws, marks = []) => [...kws.filter(k => !marks.some(m => m.id === k.id)), ...marks];
const LABEL = { frantumare: 'Frantumazione', volatile: 'Volatilità' }, call = (k) => LABEL[k.id || k.topic] || k.label[0].toUpperCase() + k.label.slice(1);
export const clip = (t, n = 170) => t.length <= n ? t : `${t.slice(0, n).replace(/\s+\S*$/, '').replace(/[,;:]$/, '')}…`;
const quote = (p, re) => { const s = said(p.text).find(x => re.test(x.toLowerCase())); return s ? clip(s) : ''; };
// La frase in cui il pezzo usa l'effetto, non quella in cui lo crea.
export const uses = (p, id) => { const sure = (p.full || p.kws)?.find(k => k.id === id && k.proof), quote = sure?.proof.sfrutta; if (sure) return quote?.text ? `${clip(clean(quote.text))}${{ clarity: ' (da Clarity, in inglese)', compendium: ' (dal Compendium, in inglese)' }[quote.src] || ''}` : ''; const re = names(id), s = said(p.text).find(x => { const t = x.toLowerCase(); return re.test(t) && (MENTIONS[id] ? trueKws([{ id, label: '', roles: [] }], x).some(k => k.roles.includes('sfrutta')) : !new RegExp(`(?:infligg|crea|crei|gener|applic|ottieni|fornisc|energia di)[^.]{0,40}(?:${re.source})|frantumarl|per frantum|\\bfrantuma (?:i|un|gli|all)`).test(t)); }); return s ? clip(s) : ''; };
const names = (id) => MENTIONS[id] || (id === 'trascendenza' ? /trascendenz/ : id === 'sfere' ? /sfer[ae] di potere/ : id === 'frantumare' ? /frantum/ : /$^/);
const low = (s) => s[0].toLowerCase() + s.slice(1);
// La frase che vale proprio per quest'arma: "spade con munizioni pesanti" non vale per una spada che usa le speciali.
const AMMO = { 1: /primari/, 2: /munizioni speciali/, 3: /munizioni pesanti/ };
const fits = (p, gun) => { const l = said(p.text).filter(x => idlePerk({ description: x }, [{ sub: -1, element: '?', name: '' }]) && !idlePerk({ description: x }, [gun]) && !Object.entries(AMMO).some(([n, re]) => Number(n) !== gun.ammo && re.test(x.toLowerCase()))); const best = l.find(x => /aument\S*[^.]{0,30}dann|dann\S*[^.]{0,20}aument/i.test(x)) || l[0]; return best ? clip(best, 250) : ''; }; // fra più frasi vale quella sui danni
const WORD = { melee: /corpo a corpo/, grenade: /granat/, class: /abilità di classe|barricat|schivat|fonte/, super: /\bsuper\b/ };
// Le condizioni non si nascondono: "dopo aver usato l'abilità, i colpi di grazia…" non è "ogni volta che la usi".
const only = (p, re) => { const s = quote(p, re).toLowerCase(); return /colpi di grazia|uccision|sconfigg/.test(s) && re !== WORD.melee ? `Se poi sconfiggi un nemico${/quest'arma/.test(s) ? ' con quell\'arma' : ''}` : ''; };
const prec = (p) => p.kind === 'melee' && /colpi di grazia precisi/i.test(p.text) ? ' con un colpo di grazia preciso' : '';
const and = (l) => l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} e ${l.at(-1)}`;

/** Con che cosa si lega p nella build, già spiegato: [{ how, gain, weight }]. "how" è il giro tra i pezzi, "gain" quello che ne esce. */
export function ties(p, have) {
  const by = new Map(), put = (k, how, gain, weight) => { const o = by.get(k); if (o) { if (how.who && !o.who.includes(how.who)) o.who.push(how.who); o.weight += 1; } else by.set(k, { ...how, who: [how.who], gain, weight }); };
  for (const h of have) if (h.id !== p.id) for (const m of moves(h, p)) put(`m-${m.key}/${m.to === p}`, { who: h.name, say: () => m.how }, m.gain, m.weight);
  for (const h of have) if (h.id !== p.id) for (const l of links(h, p)) {
    const mine = (id) => plays(p, id, 'sfrutta', h) && plays(h, id, 'genera', p);
    if (EFFECT[l.topic]) { const user = mine(l.topic) ? p : h, use = uses(user, l.topic); if (l.weight < 5 || !use) continue; // senza una frase che lo usa davvero non è un legame
      put(`${l.topic}/${user === p}`, { who: h.name, say: (who) => user === p ? `${and(who)} ${who.length > 1 ? 'creano' : 'crea'} ${call(l)}, e questo pezzo lo usa` : `Crea ${call(l)}, che serve a ${and(who)}` }, user === p ? use : `${h.name}: ${use}`, l.weight); }
    else if (l.via) { const user = l.maker === h.id ? p : h, use = uses(user, l.via[1]); if (!use) continue; const [from, to] = l.via.map(id => call({ id, label: NAMES[id] }));
      put(`${l.topic}/${user === p}`, { who: h.name, say: (who) => user === p ? `In modo indiretto: ${and(who)} ${who.length > 1 ? 'applicano' : 'applica'} ${from}, che accumulandosi porta a ${to}, e questo pezzo lo usa` : `In modo indiretto: applica ${from}, che accumulandosi porta a ${to}, e serve a ${and(who)}` }, user === p ? use : `${h.name}: ${use}`, l.weight); }
    else if (l.topic === 'arma') { const gun = h.kind === 'arma' ? h : p, other = gun === h ? p : h, use = fits(other, gun); put('arma', { who: h.name, say: (who) => gun === h ? `Il suo effetto vale per ${and(who)}` : `${and(who)} ${who.length > 1 ? 'funzionano' : 'funziona'} con quest'arma` }, use && other !== p ? `${h.name}: ${use}` : use, l.weight); }
    else if (l.topic.startsWith('a-')) { const a = l.topic.slice(2), gives = p.flows.some(f => f.to === a), on = gives ? h : p, next = on.flows.find(f => f.from === a), gain = next ? `${only(on, WORD[a]) || `Ogni volta che ${CAUSE[a]}`}, ${on === p ? 'questo pezzo' : on.name} ${next.to ? `ti ridà ${ABILITY[next.to].the}` : GIFT[next.gift]?.[0] || 'riparte'}` : '';
      put(`${a}/${gives}`, { who: h.name, say: (who) => gives ? `Ti ridà ${ABILITY[a].the}${prec(p)}, e ${and(who)} ${who.length > 1 ? 'partono' : 'parte'} da lì` : `${and(who)} ${who.length > 1 ? 'ti ridanno' : 'ti ridà'} ${ABILITY[a].the}${who.length > 1 ? '' : prec(h)}, e questo pezzo parte da lì` }, gain, l.weight); }
  }
  return [...by.values()].map(({ say, who, gain, weight }) => ({ how: say(who.slice(0, 3)), who, gain, weight })).sort((a, b) => b.weight - a.weight);
}

const ROLE = { clear: ['Colpisce più nemici insieme', 'gruppi'], live: ['È un\'arma che ti protegge mentre la usi', 'vivo'], boss: ['Regge la fase danni con il boss', 'danni'], elite: ['Danni concentrati, per i nemici potenti', 'danni'] };
/** Quello che un pezzo dà da solo: [{ text, job }]. */
export function gives(p) {
  const out = p.kws.filter(k => k.roles.includes('genera') && EFFECT[k.id]).map(k => ({ text: `${call(k)}: ${EFFECT[k.id][0]}`, job: EFFECT[k.id][1], key: k.id }));
  for (const f of p.flows) { const word = WORD[f.from], on = word && only(p, word) ? `${CAUSE[f.from]} e poi sconfiggi un nemico` : f.from === 'weapon' && p.subs && /pistola d'oro/i.test(p.text) ? 'usi la super' : CAUSE[f.from], g = f.to ? [`ti ridà ${ABILITY[f.to].the}`, 'giro'] : GIFT[f.gift]; if (g && !(f.gift === 'orbs' && out.some(o => o.key === 'sfere')) && !out.some(o => o.key === (f.to || f.gift)) && !(f.gift === 'heal' && out.some(o => ['cura', 'ristoro'].includes(o.key)))) out.push({ text: on ? `Quando ${on}, ${g[0]}` : g[0][0].toUpperCase() + g[0].slice(1), job: g[1], key: f.to || f.gift }); }
  if (p.kind === 'arma') for (const r of rolesOf(p)) if (ROLE[r] && !out.some(o => o.job === ROLE[r][1])) out.push({ text: ROLE[r][0], job: ROLE[r][1], key: `r-${r}` });
  return out;
}
/** Chi fa già ogni lavoro nella build: { gruppi: [nomi], ... }. */
export function doing(have) {
  const out = Object.fromEntries(Object.keys(JOB).map(k => [k, []]));
  for (const p of have) { const l = new Set(gives(p).map(g => g.job)); if (p.kind === 'super') l.add('danni'); for (const j of l) out[j]?.push(p.name); }
  return out;
}

/**
 * Tutto il perché di un candidato: { how: [{ how, gain }], for: [{ text, job, first }] }. first: finora quel lavoro non lo faceva nessuno.
 * own: le abilità che hai scelto, per i pezzi che parlano solo di super, granata o corpo a corpo.
 */
export function explain(p, have) {
  const how = ties(p, have), now = doing(have.filter(h => h.id !== p.id)), seen = new Set();
  // "Le tue granate da stasi…": non è un legame tra effetti, ma l'abilità ce l'hai ed è quella.
  if (!how.length && p.kind !== 'arma') for (const [a, k] of [['super', 'super'], ['grenade', 'granata'], ['melee', 'melee'], ['class', 'classe']]) { const mine = have.find(h => h.kind === k), s = mine && quote(p, WORD[a]); if (s) { how.push({ how: `Riguarda ${mine.name}, che hai scelto`, gain: s, weight: 2 }); break; } }
  return { how: how.slice(0, 2), for: gives(p).filter(g => !seen.has(g.job + g.text) && seen.add(g.job + g.text)).sort((a, b) => !now[b.job]?.length - !now[a.job]?.length || !!b.job - !!a.job).slice(0, 2).map(g => ({ ...g, first: !!g.job && !now[g.job].length, by: now[g.job] || [] })) };
}
/** Lo stesso, in HTML breve per le schede. */
export function whyHtml(p, have, esc, roles = true) {
  const x = explain(p, have), li = [], quoted = new Set(); // la stessa citazione una volta sola
  if (!roles) x.for = x.for.filter(g => !/^r-/.test(g.key));
  for (const t of x.how) { const q = t.gain.replace(/^[^:]{3,40}: /, ''); if (quoted.has(q)) t.gain = ''; quoted.add(q); }
  for (const t of x.how) li.push(`<span class="bn-y"><b>Con i tuoi pezzi</b> <span class="si">${esc(t.how)}.</span>${t.gain ? ` ${esc(t.gain)}${/[.!?…]$/.test(t.gain) ? '' : '.'}` : ''}</span>`);
  x.for.forEach((g, i) => li.push(!g.job || (i && x.for[0].job === g.job) ? `<span class="bn-y"><b>${i ? 'Ti dà anche' : 'Ti dà'}</b> ${esc(low(g.text))}.</span>`
    : `<span class="bn-y"><b>Ti serve per</b> ${esc(low(JOB[g.job][0]))}${g.first ? ', e finora non lo fa nessuno' : ''}. ${esc(g.text)}.</span>`));
  return li.join('');
}

/** Il promemoria: perché questo pezzo è nella build, in una riga. Si rilegge a ogni scelta, quindi vale per la build di adesso. */
export function shortWhy(p, have) {
  const x = explain(p, have.filter(h => h.id !== p.id)), g = x.for.find(y => y.job), who = [...new Set(x.how.flatMap(t => t.who || []))].slice(0, 2), via = g && EFFECT[g.key] ? g.text.split(':')[0] : '';
  return [g && `${JOB[g.job][0]}${via ? ` con ${via}` : ''}`, who.length && `${g ? 'lavora' : 'Lavora'} con ${and(who)}`, !g && !who.length && x.how[0]?.how].filter(Boolean).join('; ');
}

/** Trascendenza (solo sottoclassi prismatiche) si carica colpendo con la Luce e con l'Oscurità: chi porta l'una e l'altra. */
const DARK = ['stasi', 'telascura'], LIGHT = ['arco', 'solare', 'vuoto'];
export const sides = (list) => ({ light: list.filter(x => LIGHT.includes(x.element)).map(x => x.name), dark: list.filter(x => DARK.includes(x.element)).map(x => x.name) });

/** Il disegno della build: che cosa le serve, chi ci pensa e il giro che la tiene insieme. */
export function plan(have, { champions = [], boss = [], stops = {}, prism = null } = {}) {
  const d = doing(have), rows = [['gruppi', d.gruppi], ['vivo', d.vivo], ['boss', boss], ['giro', d.giro]].map(([k, by]) => ({ k, label: k === 'boss' ? 'Danni al boss' : JOB[k][0], why: k === 'boss' ? 'serve un\'arma che regga la fase danni' : JOB[k][1], by }));
  for (const c of champions) rows.push({ k: `c${c}`, label: `Campioni ${{ 1: 'barriera', 2: 'sovraccarichi', 3: 'inarrestabili' }[c]}`, why: 'in questa attività ci sono', by: stops[c] || [] });
  if (prism) rows.push({ k: 'tr', label: 'Caricare Trascendenza', why: `${EFFECT.trascendenza[0]}. Si carica colpendo sia con la Luce sia con l'Oscurità`, by: prism.light.length && prism.dark.length ? [prism.light[0], prism.dark[0]] : [], lack: prism.light.length ? 'ti manca chi colpisce con l\'Oscurità (stasi o telascura)' : prism.dark.length ? 'ti manca chi colpisce con la Luce (arco, solare o vuoto)' : '' });
  const chain = []; have.forEach((p, i) => { for (const t of ties(p, have.slice(0, i))) chain.push({ name: p.name, ...t }); });
  const seen = new Set(); return { rows, chain: chain.sort((a, b) => b.weight - a.weight).filter(c => !seen.has(c.gain) && seen.add(c.gain)).slice(0, 3) };
}

