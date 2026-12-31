// Come si legano due pezzi, detto a parole. È quello che lo Spettro usa per ragionare con te nella conversazione (builder-chat.js):
// un pezzo crea un effetto e l'altro lo usa, uno ti ridà un'abilità e l'altro parte da lì, uno è l'arma di cui l'altro parla.
// Niente pagina qui dentro: si prova anche con Node.
import { honest, PENALTIES } from './perk-needs.js';
import { plays, PATHS, NAMES } from './keyword-marks.js';
import { idlePerk, SURVIVE } from './build-rules.js';
import { flowsOf, ABILITY } from './perk-flows.js';

const ELEMENT_OF = { arco: 'ad arco', solare: 'solari', vuoto: 'da vuoto', stasi: 'da stasi', telascura: 'da telascura', cinetica: 'cinetiche' };
const ANY_GUN = { sub: -1, element: '?', name: '' };
// A parità di voto l'ordine dipende dal pezzo di partenza: in ordine alfabetico uscirebbero sempre gli stessi.
const shuffle = (seed, id) => { let h = 2166136261; for (const c of `${seed}/${id}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h ^= h >>> 15; return Math.imul(h, 2246822507) >>> 0; };
/** Un pezzo pronto per ragionare. Cura, dove non è verificata, come legame non vale: la creano in tanti e quasi nessuno la usa. raw: { id, kind, name, icon, text, ... }; kws: le sue parole chiave. */
export function piece(raw, kws = []) { const text = raw.text || ''; return { ...raw, text, kws: honest(kws, text).map(k => k.id === 'cura' && !k.marked ? { ...k, roles: k.roles.filter(r => r === 'genera') } : k), flows: flowsOf(text) }; }

// Con una condizione ("quando equipaggi una super ad arco") il ruolo vale solo se la build, o l'altro pezzo, la soddisfa.
const has = plays;
// "Lanciagranate" e "armi solari": il testo vuole un'arma precisa. Sì solo se con un'arma qualunque non funzionerebbe.
const wantsGun = (p, gun) => p.kind !== 'arma' && gun.kind === 'arma' && !!idlePerk({ description: p.text }, [ANY_GUN]) && !idlePerk({ description: p.text }, [gun]);
// Di quale abilità si tratta quando il pezzo è lui stesso un'abilità.
const IS = { granata: 'grenade', melee: 'melee', classe: 'class', super: 'super' };

// Chi crea un effetto e insieme lo usa di solito basta a sé stesso; se la frase in cui lo usa è verificata, il legame è vero.
const both = (p, id) => p.kws.some(k => k.id === id && k.proof?.sfrutta) ? 5 : 2;

// Un effetto che porta a un altro: abbastanza Bruciatura e parte Innesco solare. Vale meno di chi crea subito quello che serve.
const BY = { bruciatura: 'se ne accumuli abbastanza', rallentamento: 'se insisti sullo stesso bersaglio' }, INDIRECT = 3;
const leads = (x, y, from, to) => has(x, from, 'genera', y) && !has(x, to, 'genera', y) && has(y, to, 'sfrutta', x);
/** I legami tra a (già nella build) e b (il candidato): [{ topic, label, say, weight }]. Quelli indiretti hanno via: [da, a]. */
export function links(a, b) {
  if (a.id === b.id) return []; // un pezzo non si lega con sé stesso
  const out = [], put = (topic, label, say, weight) => { if (!out.some(x => x.topic === topic)) out.push({ topic, label, say, weight }); };
  for (const k of new Map([...a.kws, ...b.kws, ...(a.wait || []), ...(b.wait || [])].map(k => [k.id, k])).values()) {
    if (has(a, k.id, 'genera', b) && has(b, k.id, 'sfrutta', a)) put(k.id, k.label, `${a.name} crea ${k.label}, ${b.name} lo usa`, has(b, k.id, 'genera', a) ? both(b, k.id) : 6);
    else if (has(b, k.id, 'genera', a) && has(a, k.id, 'sfrutta', b)) put(k.id, k.label, `${b.name} crea ${k.label}, che serve a ${a.name}`, has(a, k.id, 'genera', b) ? both(a, k.id) : 7);
  }
  for (const [from, to] of PATHS) for (const [x, y] of [[a, b], [b, a]]) if (leads(x, y, from, to)) {
    const n = (id) => [...a.kws, ...b.kws].find(k => k.id === id)?.label || NAMES[id];
    if (!out.some(o => o.topic === to || o.via?.[1] === to)) out.push({ topic: `via-${to}`, via: [from, to], maker: x.id, label: `${n(to)}, passando da ${n(from)}`, say: `${x.name} applica ${n(from)}, che ${BY[from]} porta a ${n(to)}: ${y.name} lo usa`, weight: INDIRECT });
  }
  for (const [x, y, w] of [[a, b, 5], [b, a, 5]]) {
    if (wantsGun(y, x)) put('arma', `Più forza a ${x.name}`, `${y.name} funziona proprio con ${x.name}`, w + 2);
    for (const f of x.flows) if (f.to && ABILITY[f.to]) {
      if (y.flows.some(g => g.from === f.to)) put(`a-${f.to}`, `Usare di più ${ABILITY[f.to].the}`, `${x.name} ti ridà ${ABILITY[f.to].the}, e ${y.name} parte da lì`, w);
      else if (IS[y.kind] === f.to) put(`a-${f.to}`, `Usare di più ${ABILITY[f.to].the}`, `${x.name} ti ridà ${y.name}`, w - 2);
    }
  }
  return out;
}

/** Che cosa dà e che cosa chiede un pezzo, a parole. */
export function describe(p) {
  const uniq = (l) => [...new Set(l)];
  return { gives: uniq([...p.kws.filter(k => k.roles.includes('genera')).map(k => k.label), ...p.flows.filter(f => ABILITY[f.to]).map(f => `ti ridà ${ABILITY[f.to].the}`)]),
    asks: uniq([...p.kws.filter(k => k.roles.includes('sfrutta') && !k.roles.includes('genera')).map(k => k.label), ...p.flows.filter(f => ABILITY[f.from]).map(f => ABILITY[f.from].the)]),
    gun: p.kind === 'arma' ? `${p.type}${ELEMENT_OF[p.element] ? `, tra le armi ${ELEMENT_OF[p.element]}` : ''}` : '' };
}

// Quello che serve a ogni build, qualunque sia il pezzo di partenza: vale anche quando i testi non legano niente.
const CLEAR = { innesco: 1, scossa: 1, volatile: 1, sbrogliamento: 1, frantumare: 1, 'carica-fulmine': 1, tessutoide: 1 };
const makes = (p, set) => p.kws.find(k => k.roles.includes('genera') && set[k.id]);
const NEEDS = [
  ['vivo', 'Restare in vita', (p) => { const k = makes(p, SURVIVE); return k ? `${p.name} ti dà ${k.label}` : p.flows.some(f => f.gift === 'heal') ? `${p.name} ti cura` : p.flows.some(f => f.gift === 'resist') ? `${p.name} ti rende più resistente` : ''; }],
  ['danni', 'Fare più danni', (p) => makes(p, { radiante: 1 }) ? `${p.name} ti rende Radiante: le armi fanno più danni` : makes(p, { indebolimento: 1 }) ? `${p.name} indebolisce il bersaglio: tutto gli fa più danni` : p.flows.some(f => f.gift === 'weaponDamage') ? `${p.name} aumenta i danni delle armi` : p.kind === 'super' ? `${p.name} è la tua fonte di danni quando è carica` : ''],
  ['gruppi', 'Ripulire i gruppi', (p) => { const k = makes(p, CLEAR); return k ? `${p.name} porta ${k.label}: colpisci più nemici insieme` : ''; }],
];
const CLOSE = /^(spada|falcione|fucile a pompa)/i;
/** Che cosa di questi pezzi risponde già a un bisogno: { vivo: [nomi], danni: [...], gruppi: [...] }. */
export const covered = (have) => Object.fromEntries(NEEDS.map(([k, , say]) => [k, have.filter(p => say(p)).map(p => p.name)]));

/** Le strade possibili da qui: temi con i pezzi che li portano avanti. have: i pezzi scelti; all: i candidati. */
export function roads(have, all) {
  const by = new Map(), seed = have.map(h => h.id).join('.');
  for (const c of all) for (const h of have) for (const l of links(h, c)) {
    const r = by.get(l.topic) || { topic: l.topic, label: l.label, items: new Map() }, old = r.items.get(c.id);
    if (!old) r.items.set(c.id, { piece: c, says: [l.say], score: l.weight + (c.owned ? 2 : 0) }); else if (!old.says.includes(l.say)) { old.says.push(l.say); old.score += l.weight / 2; }
    by.set(l.topic, r);
  }
  const near = have.find(h => h.kind === 'arma' && CLOSE.test(h.type)), done = covered(have);
  for (const [topic, label, say] of NEEDS) { const items = new Map();
    for (const c of all) { const s = say(c); if (!s) continue; const tie = have.flatMap(h => links(h, c)); items.set(c.id, { piece: c, says: [s, ...tie.map(l => l.say)], score: 3 + tie.reduce((n, l) => n + l.weight, 0) + (c.owned ? 2 : 0) }); }
    if (items.size) by.set(`b-${topic}`, { topic: `b-${topic}`, label, need: true, missing: !done[topic].length, note: topic === 'vivo' && near ? `Con ${near.name} combatti da vicino` : '', items }); }
  const out = [...by.values()].map(r => ({ ...r, items: [...r.items.values()].sort((a, b) => b.score - a.score || shuffle(seed, a.piece.id) - shuffle(seed, b.piece.id)) }));
  // Una strada con tre pezzi dice più di una con ottanta: quella la prendono tutti.
  return out.sort((a, b) => !!a.need - !!b.need || Math.min(b.items.length, 8) - Math.min(a.items.length, 8) || a.items.length - b.items.length);
}

/** Pezzi di tipo diverso, a turno: così a ogni giro vedi esotiche, frammenti e armi, non quattro frammenti di fila. */
export function mixed(items, n, turn = 0) {
  const kinds = new Map(); for (const x of items) { const l = kinds.get(x.piece.kind) || []; l.push(x); kinds.set(x.piece.kind, l); }
  const out = []; for (let i = 0; out.length < items.length; i++) for (const l of kinds.values()) if (l[i]) out.push(l[i]);
  const from = out.length > n ? (turn * n) % out.length : 0;
  return out.slice(from, from + n);
}

const AMMO = [[/arm[ai] primari[ae]|munizioni primarie/i, 1, 'primarie'], [/munizioni speciali/i, 2, 'speciali'], [/munizioni pesanti/i, 3, 'pesanti']];
const HITS = { weaponDamage: 'Aumenta i danni delle armi', reload: 'Ricarica l\'arma' };
/**
 * Che cosa fa un pezzo per un'arma: buff su di te e debuff sul bersaglio. gun può mancare: allora vale per un'arma qualunque.
 * Torna { buffs, debuffs }: [{ label, more: aumenta i danni, off: perché con quest'arma non vale }]. Conta gli effetti, non quanto sono forti.
 */
export function forGun(p, gun) {
  const said = p.text.split(/(?<=[.!?])\s+|\n+/), off = (re) => { const s = said.filter(x => re.test(x)); return gun && s.length && s.every(x => idlePerk({ description: x }, [gun])) ? `non vale per ${gun.name}` : ''; };
  const gift = (g) => { const s = said.filter(x => flowsOf(x).some(f => f.gift === g)); return gun && s.length && s.every(x => idlePerk({ description: x }, [gun])) ? `non vale per ${gun.name}` : ''; };
  const buffs = [...new Set(p.flows.map(f => f.gift).filter(g => HITS[g]))].map(g => ({ label: HITS[g], more: g === 'weaponDamage', off: gift(g) }));
  if (has(p, 'radiante', 'genera')) buffs.unshift({ label: 'Radiante: le armi fanno più danni', more: true, off: '' });
  const debuffs = Object.keys(PENALTIES).filter(id => has(p, id, 'genera')).map(id => ({ label: id === 'indebolimento' ? 'Indebolimento: il bersaglio subisce più danni da tutto' : PENALTIES[id], more: id === 'indebolimento', off: '' }));
  if (!debuffs.some(d => d.more) && /drasticamente più deboli/i.test(p.text)) debuffs.unshift({ label: 'Il bersaglio subisce più danni', more: true, off: off(/più deboli/i) });
  const score = [...buffs, ...debuffs].reduce((n, x) => n + (x.off ? 0 : x.more ? 3 : 1), 0) + (gun && p.kind !== 'arma' && wantsGun(p, gun) ? 3 : 0);
  // "Spade con munizioni pesanti": con una spada a munizioni speciali quella frase non vale, le altre sì.
  const made = !!gun && wantsGun(p, gun), ammo = made && AMMO.find(([re, n]) => n !== gun.ammo && said.some(x => re.test(x)));
  return { buffs, debuffs, made, part: ammo ? `una parte dell'effetto vale solo con munizioni ${ammo[2]}, e ${gun.name} usa quelle ${AMMO.find(a => a[1] === gun.ammo)?.[2] || 'di un altro tipo'}` : '', score };
}
/** Le frasi di Clarity con un numero sui danni delle armi, sui debuff o sulla resistenza: si citano così come sono, in inglese. */
export const numbers = (blocks) => (blocks || []).map(l => l.map(x => x.text || (x.cls?.[0] ? '' : '')).join('').trim()).filter(t => /\d+(?:\.\d+)?%/.test(t) && /weapon damage|weaken|sword|debuff|damage taken|damage resist|radiant|all damage/i.test(t)).slice(0, 4);
