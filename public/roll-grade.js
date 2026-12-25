// Voto di un roll, da S a F, confrontandolo con i roll consigliati dalla community. Lo usano sia il server sia la pagina dell'arma.
//   S  god roll: i due tratti segnati come migliori, con canna e caricatore consigliati
//   A  good roll: i due tratti migliori senza il resto, oppure un altro consiglio completo
//   B  due tratti consigliati insieme, ma non tra i migliori, e canna o caricatore diversi
//   C  uno solo dei due tratti, con canna e caricatore consigliati       D  uno solo dei due tratti
//   E  nessun tratto, solo canna o caricatore                            F  niente di consigliato
export const GRADES = ['S', 'A', 'B', 'C', 'D', 'E', 'F'];
export const GRADE_LABEL = { S: 'God roll', A: 'Good roll', B: 'Buono', C: 'Discreto', D: 'Debole', E: 'Scarso', F: 'Da scartare' };
export const MODES = [['pve', 'PvE'], ['pvp', 'PvP']];

// Quanti tratti si possono avere insieme: due tratti nella stessa colonna non contano due volte.
function traitsIn(traits, cols) {
  let best = [];
  const go = (n, used, got) => {
    if (got.length > best.length) best = got;
    if (n === traits.length || best.length === traits.length) return;
    cols.forEach((c, i) => { if (!used.includes(i) && c.includes(traits[n])) go(n + 1, [...used, i], [...got, traits[n]]); });
    go(n + 1, used, got);
  };
  go(0, [], []);
  return best;
}

/**
 * combos: [{ t: [tratto], x: [[canna, …], [caricatore, …]], pve, pvp }] dove pve e pvp valgono 0 (no), 1 (consigliato) o 2 (il migliore)
 * cols: per ogni colonna dell'arma, i perk che quella copia può avere (il primo è quello attivo)
 * Restituisce { g, pve, pvp, mode, have, miss, turn } oppure null se nessuno consiglia quest'arma.
 */
export function gradeRoll(combos, cols) {
  if (!combos?.length) return null;
  const out = {};
  let top = null;
  for (const [mode] of MODES) {
    let best = null;
    for (const c of combos) {
      if (!c[mode]) continue;
      const got = traitsIn(c.t, cols), extra = c.x.map(list => list.find(n => cols.some(k => k.includes(n)))), full = extra.every(Boolean);
      const all = got.length === c.t.length;
      const g = all ? (c[mode] === 2 ? (full ? 0 : 1) : (full ? 1 : 2)) : got.length ? (full ? 3 : 4) : extra.some(Boolean) ? 5 : 6;
      const rank = g * 10 - got.length - extra.filter(Boolean).length;
      if (!best || rank < best.rank) best = { rank, g, got, extra: extra.filter(Boolean), c };
    }
    if (!best) continue;
    out[mode] = GRADES[best.g];
    if (!top || best.rank < top.rank) top = { ...best, mode };
  }
  if (!top) return null;
  const have = [...top.got, ...top.extra], first = cols.map(c => c[0]);
  return { g: GRADES[top.g], ...out, mode: top.mode, have, miss: top.c.t.filter(t => !top.got.includes(t)), rest: top.c.x.some((l, i) => !l.some(n => have.includes(n))),
    turn: have.filter(n => !first.includes(n)) };
}

// Il perché, in una riga.
export function gradeWhy(r) {
  const both = MODES.filter(([m]) => r[m]).map(([m, l]) => `${l} ${r[m]}`).join(', ');
  const say = r.g === 'F' ? 'nessun perk consigliato' : r.g === 'E' ? `solo ${r.have.join(' e ')}`
    : `ha ${r.have.join(', ')}${r.miss.length ? `; gli manca ${r.miss.join(' e ')}` : r.rest ? '; canna o caricatore non sono quelli consigliati' : ''}`;
  return `${GRADE_LABEL[r.g]} (${both}): ${say}.${r.turn.length ? ` Da attivare: ${r.turn.join(', ')}.` : ''}`;
}
export const gradeBadge = (r, esc) => r ? `<span class="rg rg-${r.g}" title="${esc(gradeWhy(r))}" aria-label="Voto ${r.g}">${r.g}</span>` : '';
