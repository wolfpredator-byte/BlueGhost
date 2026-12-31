// Che cosa deve esserci nella sottoclasse perché un'armatura esotica faccia il suo effetto: "Modifica Pistola d'oro", "mentre hai una super solare equipaggiata".
// Si legge dal testo del gioco, confrontato con i nomi dei pezzi della classe. L'abilità di classe non conta: ce l'hanno tutte le sottoclassi.
const KINDS = ['super', 'granata', 'melee', 'natura'];
const ELEMENT = { arco: 'ad arco', solare: 'solar[ei]', vuoto: 'da vuoto', stasi: 'da(?:lla)? stasi|della stasi', telascura: 'da telascura' }, SAY = { arco: 'ad arco', solare: 'solare', vuoto: 'da vuoto', stasi: 'da stasi', telascura: 'da telascura' };
const ANY = Object.values(ELEMENT).join('|'), OF = { super: ['super', 'una super'], granata: ['granat[ae]', 'una granata'], melee: ['corpo a corpo(?: potenziat[oi])?', 'un corpo a corpo'] };
// I testi delle esotiche a volte accorciano o declinano il nome del pezzo.
const ALSO = { 'Pugni della distruzione': ['Pugno della distruzione'], 'Coltello da lancio bilanciato': ['Coltello bilanciato'], 'Coltello esplosivo di prossimità': ['Coltello di prossimità'], 'Creatura degli antichi dèi': ['anime da vuoto'] };
const safe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), named = (n) => new RegExp(`(?<![\\p{L}']|crea una )${safe(n).replace(/^Granata /, 'Granat[ae] ').replace(/saettante$/, 'saettant[ei]').replace(/dispersiva$/, 'dispersiv[ae]')}(?!\\p{L})`, 'u');
/** I modi in cui un testo può chiamare un pezzo: "Scoccata dell'ombra: Trappola mortale" è anche "Trappola mortale", "Pistola d'oro - Tiratore" è "Pistola d'oro". */
const callsOf = (n) => [n, ...(n.includes(' - ') ? [n.split(' - ')[0]] : []), ...(n.includes(': ') ? n.split(': ') : []), ...(ALSO[n] || [])];

/** [{ say, name, fits(pezzo) }]: basta che ce ne sia uno perché l'esotica lavori; più ce ne sono, meglio è. pieces: i pezzi della classe { kind, name, el }. */
export function exoticNeeds(exo, pieces) {
  let text = (exo?.text || '').replace(/\[[^\]]*\]\s?/g, ''); const out = new Map(), pool = pieces.filter(p => KINDS.includes(p.kind));
  // Prima i nomi più lunghi: "Bomba nova: Cataclisma" non deve contare anche come "Bomba nova".
  const calls = pool.flatMap(p => callsOf(p.name).map(c => [c, p])).sort((a, b) => b[0].length - a[0].length);
  for (const c of new Set(calls.map(([c]) => c))) if (named(c).test(text)) { const by = new Set(calls.filter(([x]) => x === c).map(([, p]) => p.name)); out.set(c, { say: c, name: true, fits: (p) => KINDS.includes(p.kind) && by.has(p.name) }); text = text.replace(new RegExp(named(c).source, 'gu'), '…'); }
  for (const [kind, [word, say]] of Object.entries(OF)) for (const m of text.matchAll(new RegExp(`${word} (${ANY})(?: o (${ANY}))?(?!\\p{L})`, 'giu'))) {
    // "una super da stasi o ad arco": ne basta una delle due, è un bisogno solo.
    const els = m.slice(1).filter(Boolean).map(t => Object.keys(ELEMENT).find(e => new RegExp(`^(?:${ELEMENT[e]})$`, 'i').test(t))), fits = (p) => p.kind === kind && els.includes(p.el);
    if (pool.some(fits)) out.set(kind + els, { say: `${say} ${els.map(e => SAY[e]).join(' o ')}`, name: false, fits }); }
  return [...out.values()];
}
/** Quanti bisogni dell'esotica può soddisfare una sottoclasse. */
export const answered = (needs, pieces, sub) => needs.filter(n => pieces.some(p => p.subs?.includes(sub) && n.fits(p)));
/** Quanto conta mettere p, viste le cose già scelte: viene prima di ogni altro legame se accende l'esotica, un po' se accende un'altra sua parte. */
export const wakes = (needs, have, p) => { const open = needs.filter(n => !have.some(h => n.fits(h))), hit = open.find(n => n.fits(p)); return hit ? { need: hit, weight: open.length === needs.length ? 1000 : 12 } : null; };
export const asleep = (needs, have) => needs.length > 0 && !needs.some(n => have.some(h => n.fits(h)));
export const orList = (l) => l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} o ${l.at(-1)}`;
