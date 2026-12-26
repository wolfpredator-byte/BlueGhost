// Gradi, campioni e archetipi: quello che un pezzo può dare, a parte i suoi perk. Lo usa la creazione guidata (builder-guida.js).
// Campioni e grado delle esotiche vengono da Bungie: https://www.bungie.net/7/en/news/article/destiny_update_9_7_0 e
// https://www.bungie.net/7/en/News/Article/dev_insights_abilities_armor_preview. I tetti per grado li hanno misurati i giocatori
// (https://skycoach.gg/blog/destiny/articles/armor-3-0-guide): le fonti differiscono di un punto o due.
import { STAT_NAMES } from './guide-rules.js';

// Punti di base di un'armatura appena trovata, al massimo del suo grado. Il capolavoro ne aggiunge fino a 15.
const TIER_MAX = { 1: 53, 2: 58, 3: 64, 4: 72, 5: 75 }, MASTERWORK = 15;
/** Il massimo che cinque pezzi possono dare: tutti di grado 5 e al capolavoro, con cinque mod da +10. */
export const SET_MAX = 5 * (TIER_MAX[5] + MASTERWORK) + 50;

export const CHAMPION = { 1: ['barriera', 'campioni barriera'], 2: ['sovraccarico', 'campioni sovraccarichi'], 3: ['inarrestabile', 'campioni inarrestabili'] };

const sum = (v) => (v || []).reduce((a, x) => a + x, 0);
/** Quanto dà un pezzo oggi, quanto può dare al capolavoro e il tetto del suo grado (null se non si sa). */
export function pieceRoom(p) {
  const exotic = p.tierType === 6, now = sum(p.base), full = now + sum(p.grow);
  // Ogni armatura esotica 3.0 ha statistiche di grado 5, tranne gli oggetti di classe, che seguono regole loro. Le vecchie non hanno archetipo.
  const tier = exotic ? (p.model ? 5 : 0) : p.gearTier || 0, top = tier ? TIER_MAX[tier] + MASTERWORK : null;
  return { tier, now, full, top: top && full <= top ? top : null };
}

// Archetipi: statistica principale e secondaria.
const ARCHETYPES = { Colossi: [4, 1], Schermagliatori: [5, 0], Artiglieri: [0, 3], Demolitori: [3, 2], Specialisti: [2, 0], Spezzassedio: [1, 3], Granatieri: [3, 4], Pugilatori: [5, 1], Devastatori: [2, 5], Esemplari: [4, 5], Inarrestabili: [0, 4], Baluardi: [1, 2] };
export const archetypeText = (model) => ARCHETYPES[model] ? ARCHETYPES[model].map(i => STAT_NAMES[i]).join(', poi ') : '';

/**
 * Cosa cercare per avvicinarsi al traguardo: { slot, model, stat, now } oppure null se il set ci arriva già.
 * Si cambia il pezzo che oggi dà meno alla statistica più importante tra quelle che mancano; mai l'esotica, che è scelta per il suo effetto.
 */
export function nextPiece(pieces, final, targets, order) {
  const short = order.filter(i => targets[i] - final[i] >= 5);
  if (!short.length) return null;
  const main = short[0], also = [...short.slice(1), ...order.filter(i => i !== main && targets[i] > 0)];
  const pick = (a, b) => Object.keys(ARCHETYPES).find(m => ARCHETYPES[m][0] === a && ARCHETYPES[m][1] === b);
  const model = also.map(i => pick(main, i)).find(Boolean) || Object.keys(ARCHETYPES).find(m => ARCHETYPES[m][0] === main);
  const p = pieces.filter(x => x.tierType !== 6).sort((a, b) => a.base[main] - b.base[main] || (a.gearTier || 0) - (b.gearTier || 0))[0];
  return p && { slot: p.slot, model, stat: main, now: p.base[main] };
}
