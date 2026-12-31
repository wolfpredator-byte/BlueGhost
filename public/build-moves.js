// Le mosse che un giocatore conosce: due pezzi che non dicono la stessa parola ma in gioco si aiutano, o una cosa che si fa in un certo ordine.
// Ogni mossa parte solo se il testo del gioco (o Clarity, citata) la conferma: senza prova non esce niente. Si prova anche con Node.
const text = (p) => (p.text || '').toLowerCase().replace(/\[[^\]]*\]\s?/g, ''), note = (p) => (p.clarity || []).map(l => Array.isArray(l) ? l.map(x => x.text || '').join('') : '').join(' ');
// "L'ondata ad arco acceca, quella da vuoto indebolisce": dipende dalla super che porti, quindi non si può promettere.
const makes = (p, id) => !/corrispondent\w* all'elemento|elemento della (?:tua )?super/.test(text(p)) && p.kws.some(k => k.id === id && k.roles.includes('genera'));
const AFTER_KILL = /ricaricare(?: quest'arma)? (?:subito )?dopo (?:un'uccisione|aver sconfitto|un colpo di grazia)/, PRECISE = /(?:uccisioni|colpi di grazia) precis[ie]/;
/** Quest'arma premia chi ricarica subito dopo un'uccisione. */
export const reloads = (g) => g.kind === 'arma' && AFTER_KILL.test(text(g));
/** Questa abilità ricarica le armi, e la ricarica conta come fatta a mano: lo dice Clarity. */
export const refills = (p) => p.kind === 'classe' && /manual reload/i.test(note(p));
export const onDraw = (p, g) => p.kind === 'armatura' && g.kind === 'arma' && /passando a questo tipo di arma/.test(text(p)) && (g.type || '').toLowerCase().split(' ').slice(0, 2).every(w => text(p).includes(w.slice(0, -1)));
/** I bonus ai danni che chiedono un'uccisione: contro un boss solo non partono. */
export const killBonus = (p) => ['arma', 'armatura'].includes(p.kind) && (AFTER_KILL.test(text(p)) && /dann/.test(text(p)) || text(p).split(/(?<=[.!?])\s+|\n+/).some(s => /dann[oi] aumentati|più danni|dann[oi] bonus/.test(s) && /uccision|colpi di grazia|sconfigg/.test(s)));

/** Le mosse tra due pezzi, dal più utile: [{ key, from, to, how, gain, weight }]. "from" aiuta "to". */
export function moves(a, b) {
  const out = [];
  for (const [x, y] of [[a, b], [b, a]]) {
    if (refills(x) && reloads(y)) out.push({ key: 'ricarica', from: x, to: y, how: `Uccidi, poi usi ${x.name}: ricarica ${y.name} da sola e fa partire il suo bonus`, gain: 'La ricarica conta come fatta a mano (fonte: Clarity)', weight: 14 });
    if (x.kind !== 'arma' && makes(x, 'radiante') && y.kind === 'arma') out.push({ key: 'radiante', from: x, to: y, how: `${x.name} ti rende Radiante, e da Radiante ${y.name} fa più danni`, gain: '', weight: 9 });
    if (makes(x, 'radiante') && y.kind === 'super' && /beneficio dall'essere radiante/.test(text(y))) out.push({ key: 'radiante-super', from: x, to: y, how: `${x.name} ti rende Radiante, e ${y.name} ne trae beneficio`, gain: 'Diventa Radiante prima di attivarla', weight: 8 });
    if (x.kind !== 'arma' && makes(x, 'indebolimento') && y.kind === 'arma') out.push({ key: 'debole', from: x, to: y, how: `${x.name} indebolisce il bersaglio, e ${y.name} gli fa più danni`, gain: '', weight: 9 });
    if (['manuf', 'frammento'].includes(x.kind) && PRECISE.test(text(x)) && y.kind === 'arma' && PRECISE.test(text(y))) out.push({ key: 'precisi', from: x, to: y, how: `${y.name} vive di uccisioni precise, e ${x.name} premia proprio quelle`, gain: '', weight: 10 });
  }
  return out;
}

/** Come si gioca, in ordine: solo i passi che questa build ha davvero. */
export function steps(have, center) {
  if (!center) return [];
  const l = [], knife = have.find(p => p.kind === 'melee'), torch = have.find(p => p.kind === 'frammento' && makes(p, 'radiante') && /corpo a corpo/.test(text(p))), draw = have.find(p => onDraw(p, center)), dodge = reloads(center) && have.find(refills);
  if (torch && knife) l.push(`Colpisci con ${knife.name}: con ${torch.name} diventi Radiante, e le armi fanno più danni.`);
  if (draw) l.push(`Passa a ${center.name}: estrarla fa partire ${draw.name}, e ogni colpo a segno aumenta i danni.`);
  if (reloads(center)) l.push(dodge ? `Dopo un'uccisione usa subito ${dodge.name}: ricarica ${center.name} e fa partire il suo bonus.` : `Dopo un'uccisione ricarica subito ${center.name}: il suo bonus parte da lì.`);
  if (draw || reloads(center)) l.push(`Finché il bonus è acceso continua con ${center.name}, senza cambiare arma.`);
  return l.length > 1 ? l : [];
}
