// La ricerca del set di armature: la usano il Builder (app.js), la creazione guidata e gli avvisi sulle armature nuove (upgrade-worker.js).
// Niente pagina qui dentro: gira anche in un Web Worker.
export const ARMOR_SLOTS = ['helmet', 'arms', 'chest', 'legs', 'classItem'];
export const STAT_MOD_COST = 3, ARMOR_ENERGY = 10; // mod da +10; energia di un'armatura potenziata al massimo (11 al livello 5)

/**
 * Ottimizzatore: sceglie un pezzo per slot tra le armature possedute. Le statistiche di ogni pezzo sono quelle di base
 * (senza mod); a queste si aggiungono i bonus dei frammenti e fino a 5 mod da +10 (una per pezzo) per raggiungere gli obiettivi.
 * used: energia già presa dalle mod da combattimento in ogni slot; dove non ne resta abbastanza, la mod da +10 non ci sta.
 * order: statistiche dalla più importante. grown: conta le armature come già al capolavoro. sets: bonus richiesti { set: pezzi }.
 * locked, excluded: copie da usare per forza o da lasciare fuori. spirits: perk che l'oggetto di classe esotico deve avere.
 * tuning: le mod di calibrazione, che sulle armature di livello 5 alzano di 5 una statistica e ne abbassano un'altra.
 * Ordine: prima i set che raggiungono gli obiettivi con meno mod, poi quelli con più punti totali (fino a 200 per statistica).
 */
export function optimizeArmor(pieces, { targets, bonus, exoticName, used = {}, tuning = {}, order = null, grown = false, sets = {}, locked = new Set(), excluded = new Set(), spirits = [],
  maxes = [200, 200, 200, 200, 200, 200], ignore = new Set(), noExotic = false, autoMods = true }) {
  // Come in DIM: una statistica ignorata non conta, e oltre il massimo i punti non valgono niente.
  targets = targets.map((t, i) => ignore.has(i) ? 0 : Math.min(t, maxes[i]));
  const fits = (p) => Math.max(ARMOR_ENERGY, p.energy?.capacity || 0) - (used[p.slot] || 0) >= STAT_MOD_COST;
  pieces = pieces.filter(p => !excluded.has(p.instanceId));
  const exoticSlot = exoticName ? pieces.find(p => p.name === exoticName)?.slot : null;
  // Con una priorità, un punto che manca alla prima statistica pesa più di dieci alla seconda; e i punti in più vanno prima in alto.
  const rank = (i) => 5 - order.indexOf(i);
  const lack = targets.map((_, i) => order ? 16 ** rank(i) : 1), extra = targets.map((_, i) => ignore.has(i) ? 0 : order ? 1 + rank(i) / 2 : 1);
  const weight = targets.map((t, i) => (t > 0 ? 1 : 0.15) * extra[i]);
  const worth = (v) => v.reduce((s, x, i) => s + x * weight[i], 0);
  // Calibrazioni possibili di ogni pezzo: { h: mod, v: statistiche che ne escono }. "flat" è il pezzo senza scambi, "up" la statistica che può alzare.
  const list = pieces.map(p => {
    const grow = (grown && p.grow) || [0, 0, 0, 0, 0, 0];
    const all = (p.tuning?.options || []).map(h => { const d = tuneDelta(tuning[h], p.tuning.plain); return { h, up: tuning[h]?.d.indexOf(5) ?? -1, v: p.tuning.plain.map((x, i) => x + d[i] + grow[i]) }; });
    const still = all.filter(o => o.up < 0).sort((x, y) => worth(y.v) - worth(x.v))[0] || { h: null, up: -1, v: p.base.map((x, i) => x + grow[i]) };
    const ups = all.filter(o => o.up >= 0);
    return { p, flat: still.v, up: ups[0]?.up ?? -1, options: [still, ...ups], set: sets[p.set?.hash] ? p.set.hash : null };
  });
  const wanted = Object.keys(sets);
  const slots = ARMOR_SLOTS.map(slot => {
    let l = list.filter(x => x.p.slot === slot);
    if (noExotic) l = l.filter(x => x.p.tierType !== 6);
    else if (exoticName) l = slot === exoticSlot ? l.filter(x => x.p.name === exoticName && spirits.every(h => x.p.perks?.some(k => k.hash === h))) : l.filter(x => x.p.tierType !== 6);
    if (l.some(x => locked.has(x.p.instanceId))) l = l.filter(x => locked.has(x.p.instanceId));
    // Via i pezzi dominati: un altro pezzo dello stesso slot (ed entrambi esotici o no) è almeno pari in ogni statistica.
    // Chi può alzare una statistica o fa parte di un set richiesto resta, a meno che l'altro non faccia lo stesso.
    l = l.filter(a => !l.some(b => b !== a && (b.p.tierType === 6) === (a.p.tierType === 6) && (a.up < 0 || a.up === b.up) && (!a.set || a.set === b.set)
      && b.flat.every((v, i) => v >= a.flat[i]) && b.flat.some((v, i) => v > a.flat[i])));
    // Pochi pezzi per slot (i più forti sulle statistiche che ti interessano, più quelli dei set richiesti): 18^5 combinazioni restano veloci.
    const rate = (x) => worth(x.flat) + (x.up >= 0 && targets[x.up] > 0 ? 5 * extra[x.up] : 0);
    l.sort((a, b) => rate(b) - rate(a));
    const keep = new Set(l.slice(0, wanted.length ? 14 : 18));
    for (const s of wanted) l.filter(x => x.set === s).slice(0, 6).forEach(x => keep.add(x));
    return [...keep];
  });
  if (slots.some(s => !s.length)) return { results: [], missing: ARMOR_SLOTS.filter((_, i) => !slots[i].length), exoticSlot };
  const keepBest = (max) => {
    const best = [];
    return { best, floor: () => (best.length === max ? best[max - 1].score : -Infinity),
      add(r) { best.push(r); best.sort((a, b) => b.score - a.score); if (best.length > max) best.pop(); } };
  };
  // Voto di un totale: prima chi arriva agli obiettivi con meno mod, poi chi ci va più vicino; a parità, più punti (fino a 200).
  // Le mod da +10 che ci stanno vanno dove recuperano di più. In "added" quante ne riceve ogni statistica.
  const miss = new Array(6), added = new Array(6);
  let need = 0;
  const scoreOf = (sum, ups, room) => {
    need = 0;
    for (let i = 0; i < 6; i++) { miss[i] = Math.max(0, targets[i] - sum[i] - ups[i]); added[i] = 0; need += Math.ceil(miss[i] / 10); }
    for (let r = Math.min(need, room); r > 0; r--) {
      let to = 0;
      for (let i = 1; i < 6; i++) if (Math.min(10, miss[i]) * lack[i] > Math.min(10, miss[to]) * lack[to]) to = i;
      miss[to] = Math.max(0, miss[to] - 10); added[to]++;
    }
    let left = 0, points = 0;
    for (let i = 0; i < 6; i++) { left += miss[i] * lack[i]; points += Math.min(maxes[i], sum[i] + added[i] * 10) * extra[i]; }
    return (need <= room ? 1e15 - need * 1e5 : -left * 1e4) + points;
  };

  // Primo giro: tutte le combinazioni, contando per ottimismo i +5 che i pezzi possono dare alle statistiche che mancano.
  const first = keepBest(60), sum = new Array(6), ups = new Array(6);
  const visit = (chosen) => {
    for (let i = 0; i < 6; i++) { sum[i] = bonus[i]; ups[i] = 0; }
    let room = 0;
    for (const x of chosen) {
      for (let i = 0; i < 6; i++) sum[i] += x.flat[i];
      if (x.up >= 0) ups[x.up] += 5;
      if (autoMods && fits(x.p)) room++;
    }
    const score = scoreOf(sum, ups, room);
    if (score > first.floor()) first.add({ score, chosen: [...chosen], room });
  };
  const chosen = [];
  const walk = (n, exotics) => {
    if (n === 5) return visit(chosen);
    for (const x of slots[n]) {
      if (x.p.tierType === 6 && exotics) continue;
      chosen[n] = x;
      // Si lascia perdere appena i pezzi che restano non bastano per i bonus dei set richiesti.
      if (wanted.length) {
        let short = 0;
        for (const s of wanted) { let have = 0; for (let i = 0; i <= n; i++) if (chosen[i].set === s) have++; short += Math.max(0, sets[s] - have); }
        if (short > 4 - n) continue;
      }
      walk(n + 1, exotics + (x.p.tierType === 6 ? 1 : 0));
    }
  };
  walk(0, 0);

  // Secondo giro: sui migliori si provano davvero tutte le calibrazioni.
  const last = keepBest(10), none = [0, 0, 0, 0, 0, 0];
  for (const { chosen, room } of first.best) {
    let top = null;
    const pick = [];
    const go = (n, now) => {
      if (n < 5) { for (const o of chosen[n].options) { pick[n] = o; go(n + 1, now.map((v, i) => v + o.v[i])); } return; }
      const score = scoreOf(now, none, room);
      if (!top || score > top.score) top = { score, feasible: need <= room, mods: need, room, modList: added.flatMap((x, i) => Array(x).fill(i)),
        final: now.map((v, i) => Math.max(0, v + added[i] * 10)), // nel gioco non si scende sotto zero
        pieces: chosen.map(x => x.p), tuning: pick.map(o => o.h) };
    };
    go(0, bonus);
    if (top.score > last.floor()) last.add(top);
  }
  return { results: last.best, missing: [], exoticSlot };
}

// Effetto di una mod di calibrazione su un pezzo: quella bilanciata dà +1 alle tre statistiche più basse.
export function tuneDelta(mod, plain) {
  if (!mod?.low) return mod?.d || [0, 0, 0, 0, 0, 0];
  const lowest = new Set(plain.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, 3).map(x => x[1]));
  return plain.map((_, i) => lowest.has(i) ? 1 : 0);
}

/**
 * Con le armature di oggi si fa meglio del set scelto? opts sono quelle di optimizeArmor, con i traguardi iniziali; current gli id dei cinque pezzi.
 * Torna null se non c'è niente da guadagnare, altrimenti { before, after, reached, swaps: [{ slot, out, in }], gains: [{ i, from, to, target }], losses, set }.
 * Meno di 5 punti su una statistica non valgono un cambio. known: il set migliore, se chi chiama l'ha già cercato con gli stessi traguardi.
 */
export function betterSet(armor, opts, current, known = null) {
  const mine = ARMOR_SLOTS.map(s => armor.find(p => p.slot === s && current.includes(p.instanceId)));
  if (mine.some(p => !p)) return null; // un pezzo non c'è più: il confronto non avrebbe senso
  const now = optimizeArmor(mine, { ...opts, locked: new Set(), excluded: new Set() }).results[0], best = known || optimizeArmor(armor, opts).results[0];
  if (!now || !best) return null;
  const order = opts.order || [0, 1, 2, 3, 4, 5], lack = (r, i) => Math.max(0, opts.targets[i] - r.final[i]);
  const first = order.find(i => Math.abs(lack(now, i) - lack(best, i)) >= 5);
  if (first == null || lack(best, first) > lack(now, first)) return null;
  const swaps = best.pieces.map((p, n) => ({ slot: ARMOR_SLOTS[n], out: mine[n], in: p })).filter(x => x.out.instanceId !== x.in.instanceId);
  if (!swaps.length) return null;
  return { before: now.final, after: best.final, reached: best.feasible, swaps, set: best,
    gains: order.filter(i => lack(now, i) - lack(best, i) >= 5).map(i => ({ i, from: now.final[i], to: best.final[i], target: opts.targets[i] })),
    losses: order.filter(i => lack(best, i) - lack(now, i) >= 5).map(i => ({ i, from: now.final[i], to: best.final[i] })) };
}

/**
 * Un pezzo appena arrivato serve davvero alla build? Conta sia le statistiche sia i set voluti (opts.sets).
 * Prima si prova a mettere solo i pezzi nuovi al posto di quelli di adesso; se non basta, anche con il resto del deposito,
 * ma allora il pezzo nuovo deve dare qualcosa che senza di lui non si otteneva. fresh: gli id nuovi.
 * Torna null, oppure quello che torna betterSet più sets: [{ h, from, to, want }].
 */
export function betterWith(armor, opts, current, fresh) {
  const mine = ARMOR_SLOTS.map(s => armor.find(p => p.slot === s && current.includes(p.instanceId)));
  if (mine.some(p => !p)) return null;
  const want = Object.entries(opts.sets || {}), order = opts.order || [0, 1, 2, 3, 4, 5], off = opts.ignore || new Set();
  const worn = (ps, h, n) => Math.min(n, ps.filter(p => String(p.set?.hash) === h).length);
  const now = optimizeArmor(mine, { ...opts, sets: {}, locked: new Set(), excluded: new Set() }).results[0];
  if (!now) return null;
  const lack = (r, i) => off.has(i) ? 0 : Math.max(0, opts.targets[i] - r.final[i]);
  const judge = (best) => {
    const sets = want.map(([h, n]) => ({ h, want: n, from: worn(mine, h, n), to: worn(best.pieces, h, n) }));
    if (sets.some(s => s.to < s.from)) return null;
    const more = sets.some(s => s.to > s.from), done = sets.some(s => s.to > s.from && s.to === s.want);
    const first = order.find(i => Math.abs(lack(now, i) - lack(best, i)) >= 5), worse = first != null && lack(best, first) > lack(now, first);
    const fall = order.reduce((a, i) => { const d = lack(best, i) - lack(now, i); return Math.abs(d) >= 5 ? a + d : a; }, 0); // sotto i 5 punti non si nota
    if (!more && (first == null || worse)) return null;
    // Un pezzo di set in più non vale una statistica importante; un bonus completato sì, se non costa troppo.
    if (more && !done && worse) return null;
    // In tutto non ci si deve allontanare: 12 punti guadagnati non valgono 48 persi altrove.
    if (fall > (done ? 30 : 0)) return null;
    const swaps = best.pieces.map((p, n) => ({ slot: ARMOR_SLOTS[n], out: mine[n], in: p })).filter(x => x.out.instanceId !== x.in.instanceId);
    if (!swaps.length) return null;
    return { before: now.final, after: best.final, reached: best.feasible && sets.every(s => s.to === s.want), swaps, set: best, sets: sets.filter(s => s.to > s.from),
      gains: order.filter(i => lack(now, i) - lack(best, i) >= 5).map(i => ({ i, from: now.final[i], to: best.final[i], target: opts.targets[i] })),
      losses: order.filter(i => lack(best, i) - lack(now, i) >= 5).map(i => ({ i, from: now.final[i], to: best.final[i] })) };
  };
  const search = (pool) => {
    const have = want.map(([h, n]) => worn(mine, h, n)), top = want.map(([h, n]) => Math.min(n, new Set(pool.filter(p => String(p.set?.hash) === h).map(p => p.slot)).size));
    let asks = [[]];
    want.forEach((_, k) => { asks = asks.flatMap(a => Array.from({ length: top[k] - have[k] + 1 }, (_, d) => [...a, top[k] - d])); });
    asks.sort((a, b) => b.reduce((x, v) => x + v, 0) - a.reduce((x, v) => x + v, 0));
    for (const a of asks) {
      const best = optimizeArmor(pool, { ...opts, sets: Object.fromEntries(want.map(([h], k) => [h, a[k]]).filter(([, n]) => n)) }).results;
      for (const b of best) { const r = judge(b); if (r) return r; }
    }
    return null;
  };
  const uses = (r) => r?.swaps.some(s => fresh.has(s.in.instanceId)), old = (p) => !fresh.has(p.instanceId) || current.includes(p.instanceId);
  const alone = search(armor.filter(p => current.includes(p.instanceId) || fresh.has(p.instanceId)));
  if (uses(alone)) return alone;
  const all = search(armor);
  if (!uses(all)) return null;
  const without = search(armor.filter(old));
  if (!without) return all;
  const pieces = (r) => want.reduce((a, [h, n]) => a + worn(r.set.pieces, h, n), 0), d = pieces(all) - pieces(without);
  const first = order.find(i => Math.abs(lack(all.set, i) - lack(without.set, i)) >= 5);
  return d > 0 || (d === 0 && first != null && lack(all.set, first) < lack(without.set, first)) ? all : null;
}
