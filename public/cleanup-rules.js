// Regole della pulizia del deposito, usate sia dal server sia dalla pagina: cosa non si tocca mai e cosa si propone di scartare.
import { GRADES } from './roll-grade.js';

export const SAFE = { exotic: 'Arma esotica', worn: 'Addosso', loadout: 'In un loadout', build: 'In una build salvata', crafted: 'Creata da te', post: 'Tra gli oggetti smarriti', fixed: 'Non si può spostare', classItem: 'Oggetto di classe esotico' };

/**
 * Pezzi usati dalle build salvate. Se la build dice quale copia usa si protegge quella; se nomina solo l'arma si proteggono tutte le copie.
 * items: [{ id, name }], nameOf(hash): nome dell'arma
 */
export function usedByBuilds(builds, items, nameOf) {
  const used = new Set(), byId = new Map(items.map(w => [w.id, w]));
  for (const b of builds) {
    const q = new URLSearchParams(b.q || ''), names = new Set();
    for (const id of [...(b.items || []), ...(q.get('a') || '').split('.')]) if (byId.has(id)) { used.add(id); names.add(byId.get(id).name); }
    for (const g of (q.get('g') || '').split(',')) {
      const n = g && nameOf(g.split(':')[0]);
      if (n && !names.has(n)) for (const w of items) if (w.name === n) used.add(w.id);
    }
  }
  return used;
}

const rank = (g) => { const i = GRADES.indexOf(g); return i < 0 ? 99 : i; };
const text = (it) => [it.name, it.type, it.element, it.model, it.set?.name, ...(it.perks || []).map(x => x.name)].join(' ').toLowerCase();
const groupBy = (list, key) => { const m = new Map(); for (const x of list) { const k = key(x); if (!m.has(k)) m.set(k, []); m.get(k).push(x); } return m; };
const byId = (a, b) => String(a.instanceId).localeCompare(String(b.instanceId));

export function rules(items, safe, marks) {
  // Quelli già da scartare non contano come "migliori", e nemmeno gli oggetti smarriti: potrebbero sparire.
  const counts = (w) => (w.itemType === 3 || w.base.some(Boolean)) && safe[w.instanceId] !== 'post' && marks[w.instanceId] !== 'junk';
  // A parità resta quello già protetto, poi quello bloccato, al capolavoro, più potente.
  const kept = (w) => safe[w.instanceId] || marks[w.instanceId] === 'keep' ? 0 : w.locked ? 1 : 2;
  const tie = (a, b) => kept(a) - kept(b) || !!b.masterwork - !!a.masterwork || (b.power || 0) - (a.power || 0) || byId(a, b);
  const open = (w, f) => !safe[w.instanceId] && !marks[w.instanceId] && (f.locked || !w.locked) && (!f.master || !w.masterwork)
    && (!f.tier || (w.gearTier || 0) < f.tier) && (!f.q || text(w).includes(f.q.trim().toLowerCase()));

  // ---------- armi ----------
  const guns = items.filter(w => w.itemType === 3), copies = groupBy(guns, w => w.name);
  // Le copie migliori di ogni arma: una per il PvE e una per il PvP (spesso la stessa).
  const bestGuns = () => {
    const best = new Set();
    for (const all of copies.values()) for (const m of ['pve', 'pvp']) {
      const top = all.filter(counts).sort((a, b) => rank(a.grade?.[m]) - rank(b.grade?.[m]) || rank(a.grade?.g) - rank(b.grade?.g) || tie(a, b))[0];
      if (top) best.add(top.instanceId);
    }
    return best;
  };
  // f: { from: 'B' (da B in giù) oppure '', by: 'g' | 'pve' | 'pvp', dup, el, type, tier, master, locked, q }. Senza voto si propone solo se il voto non conta.
  const weapons = (f) => {
    const best = f.dup && bestGuns(), by = f.by || 'g', gradeOf = (w) => w.grade && (w.grade[by] || 'F');
    return guns.filter(w => open(w, f) && (!f.from || (w.grade && rank(gradeOf(w)) >= rank(f.from))) && (!best || !best.has(w.instanceId))
        && (!f.el || w.elementHash === f.el) && (!f.type || w.type === f.type))
      .sort((a, b) => (b.grade ? rank(gradeOf(b)) : -1) - (a.grade ? rank(gradeOf(a)) : -1) || a.name.localeCompare(b.name) || (a.power || 0) - (b.power || 0));
  };

  // ---------- armature ----------
  const plates = items.filter(w => w.itemType === 2 && w.base);
  // Statistiche alla pari: tutte come se fossero al capolavoro, senza la calibrazione (che si può cambiare).
  const stats = new Map(plates.map(w => [w.instanceId, (w.tuning?.plain || w.base).map((v, i) => v + (w.grow?.[i] || 0))]));
  const total = (w) => stats.get(w.instanceId).reduce((a, v) => a + v, 0);
  const bonus = (w) => { const s = stats.get(w.instanceId), o = s.map((v, i) => i).sort((a, b) => s[b] - s[a] || a - b); return o[2]; }; // la terza statistica
  // Un'esotica si confronta solo con le sue copie; le altre con i pezzi dello stesso slot, classe e (se conta) set.
  const kind = (w, set) => [w.slot, w.classType, w.tierType === 6 ? w.name : set ? w.set?.hash || '-' : ''].join('|');
  // b sostituisce a: nessuna statistica più bassa, livello almeno uguale e le stesse calibrazioni possibili. A parità completa ne resta uno solo.
  const beats = (b, a) => {
    const x = stats.get(b.instanceId), y = stats.get(a.instanceId), tb = b.gearTier || 0, ta = a.gearTier || 0;
    if (tb < ta || x.some((v, i) => v < y[i]) || (a.tuning && !a.tuning.options.every(h => b.tuning?.options.includes(h)))) return false;
    const equal = tb === ta && x.every((v, i) => v === y[i]) && (b.tuning?.options.length || 0) === (a.tuning?.options.length || 0);
    return !equal || tie(b, a) < 0;
  };
  // Il migliore tra i pezzi che sostituiscono w.
  const overcome = (w, group) => (group || []).filter(o => o !== w && beats(o, w)).sort((a, c) => total(c) - total(a) || tie(a, c))[0];
  // f: { how: 'beaten' | 'best' | 'all', set, model, bonus, below, cls, slot, exotic, tier, master, locked, q }
  const armor = (f) => {
    const why = new Map(), groups = groupBy(plates.filter(counts), w => kind(w, f.set));
    // Totale 0: Bungie non ha mandato le statistiche, quindi non si può giudicare.
    let pick = plates.filter(w => open(w, f) && w.base.some(Boolean) && (f.exotic || w.tierType !== 6) && (!f.cls || String(w.classType) === f.cls) && (!f.slot || w.slot === f.slot) && (!f.below || total(w) < f.below));
    if (f.how === 'beaten') pick = pick.filter(w => { const b = overcome(w, groups.get(kind(w, f.set))); if (b) why.set(w.instanceId, b); return b; });
    if (f.how === 'best') {
      const key = (w) => [kind(w, f.set), f.model && (w.model || '-'), f.bonus && bonus(w)].join('|');
      const top = new Map([...groupBy(plates.filter(counts), key)].map(([k, l]) => [k, l.sort((a, b) => (b.gearTier || 0) - (a.gearTier || 0) || total(b) - total(a) || tie(a, b))[0]]));
      pick = pick.filter(w => { const b = top.get(key(w)); if (b === w) return false; why.set(w.instanceId, b); return true; });
    }
    return { list: pick.sort((a, b) => a.name.localeCompare(b.name) || total(a) - total(b)), why };
  };

  // ---------- un oggetto appena ottenuto ----------
  // is: 'first' (non c'era niente di simile), 'better', 'same', 'worse', 'none' (senza voto); than: il pezzo con cui si confronta;
  // over: quante armature sostituisce; sound: 'good' da tenere, 'look' da guardare, null il resto.
  const verdict = (w) => {
    if (w.itemType === 3) {
      const others = copies.get(w.name).filter(o => o !== w && counts(o));
      const top = (m) => others.slice().sort((a, b) => rank(a.grade?.[m]) - rank(b.grade?.[m]) || tie(a, b))[0];
      if (w.tierType === 6) return others.length ? { is: 'same', than: others.sort(tie)[0], sound: null } : { is: 'first', sound: 'good' };
      if (!w.grade) return { is: 'none', than: others.sort(tie)[0], sound: 'look' };
      const good = (r) => r <= rank('A') ? 'good' : r <= rank('B') ? 'look' : null;
      if (!others.length) return { is: 'first', sound: good(rank(w.grade.g)) || (rank(w.grade.g) <= rank('C') ? 'look' : null) };
      // Meglio in almeno una modalità; tra le due conta quella con il voto più alto.
      const modes = ['pve', 'pvp'].filter(m => w.grade[m]).sort((a, b) => rank(w.grade[a]) - rank(w.grade[b]));
      const up = modes.find(m => rank(w.grade[m]) < rank(top(m).grade?.[m]));
      if (up) return { is: 'better', mode: up, than: top(up), sound: good(rank(w.grade[up])) };
      const even = modes.find(m => rank(w.grade[m]) === rank(top(m).grade?.[m]));
      return { is: even ? 'same' : 'worse', mode: even || modes[0], than: top(even || modes[0]), sound: null };
    }
    if (!w.base.some(Boolean)) return { is: 'none', sound: 'look' };
    const group = plates.filter(o => o !== w && counts(o) && kind(o, true) === kind(w, true)), b = overcome(w, group);
    if (b) return { is: 'worse', than: b, sound: null };
    const over = group.filter(o => beats(w, o)).length, high = (w.gearTier || 0) >= 5;
    if (over) return { is: 'better', over, sound: high ? 'good' : 'look' };
    const twin = group.filter(o => o.model === w.model && bonus(o) === bonus(w)).sort((a, c) => total(c) - total(a))[0];
    return twin ? { is: 'same', than: twin, sound: null } : { is: 'first', sound: high ? 'good' : 'look' };
  };
  return { weapons, armor, verdict, total, stats: (w) => stats.get(w.instanceId), copies: (w) => copies.get(w.name)?.length || 1 };
}
