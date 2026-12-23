// Regole della pulizia del deposito, usate sia dal server sia dalla pagina: cosa non si tocca mai e cosa si propone di scartare.
import { GRADES } from './roll-grade.js';

export const SAFE = { exotic: 'Esotica', locked: 'Bloccata in gioco', worn: 'Addosso', loadout: 'In un loadout', build: 'In una build salvata', crafted: 'Creata da te', post: 'Tra gli oggetti smarriti', fixed: 'Non si può spostare' };

/**
 * Copie usate dalle build salvate. Se la build dice quale copia usa si protegge quella; se nomina solo l'arma si proteggono tutte le copie.
 * weapons: [{ id, name }], nameOf(hash): nome dell'arma
 */
export function usedByBuilds(builds, weapons, nameOf) {
  const used = new Set(), byId = new Map(weapons.map(w => [w.id, w]));
  for (const b of builds) {
    const q = new URLSearchParams(b.q || ''), names = new Set();
    for (const id of [...(b.items || []), ...(q.get('a') || '').split('.')]) if (byId.has(id)) { used.add(id); names.add(byId.get(id).name); }
    for (const g of (q.get('g') || '').split(',')) {
      const n = g && nameOf(g.split(':')[0]);
      if (n && !names.has(n)) for (const w of weapons) if (w.name === n) used.add(w.id);
    }
  }
  return used;
}

const rank = (g) => { const i = GRADES.indexOf(g); return i < 0 ? 99 : i; };

// Le copie migliori di ogni arma, una per il PvE e una per il PvP (spesso la stessa). A parità resta quella già protetta, poi la più potente.
export function bestCopies(weapons, safe, marks) {
  const groups = new Map(), best = new Set();
  for (const w of weapons) groups.set(w.name, [...(groups.get(w.name) || []), w]);
  const kept = (w) => safe[w.instanceId] || marks[w.instanceId] === 'keep' ? 0 : 1;
  for (const all of groups.values()) {
    // Quelle già da scartare non contano, e nemmeno gli oggetti smarriti: potrebbero sparire.
    const list = all.filter(w => safe[w.instanceId] !== 'post' && (marks[w.instanceId] !== 'junk' || safe[w.instanceId]));
    for (const m of ['pve', 'pvp']) {
      const top = [...list].sort((a, b) => rank(a.grade?.[m]) - rank(b.grade?.[m]) || rank(a.grade?.g) - rank(b.grade?.g)
        || kept(a) - kept(b) || !!b.masterwork - !!a.masterwork || (b.power || 0) - (a.power || 0) || String(a.instanceId).localeCompare(String(b.instanceId)))[0];
      if (top) best.add(top.instanceId);
    }
  }
  return { best, count: (w) => groups.get(w.name)?.length || 1 };
}

// f: { from: 'B' (da B in giù) oppure '', dup, el, type, q }. Senza voto si propone solo se il voto non conta.
export function propose(weapons, safe, marks, f) {
  const { best } = bestCopies(weapons, safe, marks), q = (f.q || '').trim().toLowerCase();
  return weapons.filter(w => !safe[w.instanceId] && !marks[w.instanceId]
      && (!f.from || (w.grade && rank(w.grade.g) >= rank(f.from))) && (!f.dup || !best.has(w.instanceId))
      && (!f.el || w.elementHash === f.el) && (!f.type || w.type === f.type)
      && (!q || [w.name, w.type, w.element, ...(w.perks || []).map(x => x.name)].join(' ').toLowerCase().includes(q)))
    .sort((a, b) => (b.grade ? rank(b.grade.g) : -1) - (a.grade ? rank(a.grade.g) : -1) || a.name.localeCompare(b.name) || (a.power || 0) - (b.power || 0));
}
