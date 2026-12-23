// Equipaggiare una build dal sito. Due tempi: planEquip() prepara l'elenco dei passi, che il giocatore vede e conferma;
// runPlan() esegue esattamente quei passi. Niente viene mai smontato: l'API di Bungie non lo permette.
// Azioni usate (permesso MoveEquipDestinyItems): TransferItem, EquipItems, InsertSocketPlugFree (solo plug gratuiti e reversibili),
// EquipLoadout e SnapshotLoadout per le dotazioni del gioco, PullFromPostmaster per gli oggetti smarriti.
import { bungie } from './auth.js';
import { BUCKETS, SLOT_OF, TUNING, tuningMods, tuningPlugs, gameLoadouts, loadoutLooks, perkPlugs, PERK_CAT, POSTMASTER, lostKey } from './player.js';
import { armorMods, builderWeapon, MOD_CATEGORY } from './builder.js';

const ITEM = 'DestinyInventoryItemDefinition';
const GENERAL_MOD = 'enhancements.v2_general';
// Mod da +10, nell'ordine di ARMOR_STATS: Armi, Salute, Classe, Granata, Super, Corpo a corpo.
const STAT_MODS = [4183296050, 1180408010, 4204488676, 1435557120, 2724608735, 4287799666];
const ARMOR = ['helmet', 'arms', 'chest', 'legs', 'classItem'].map(k => BUCKETS[k]);
const WEAPONS = ['kinetic', 'energy', 'power'].map(k => BUCKETS[k]);
const PAUSE_MS = 150;

// Quello che un personaggio ha addosso, con tutti i plug: serve per tornare a com'era.
export function wornState(store, raw, character) {
  const bucket = (h) => store.getDef(ITEM, h >>> 0)?.inventory?.bucketTypeHash;
  return (raw.characterEquipment?.data?.[character]?.items || []).filter(i => [...ARMOR, ...WEAPONS, BUCKETS.subclass].includes(bucket(i.itemHash)))
    .map(i => ({ id: String(i.itemInstanceId), hash: i.itemHash >>> 0, sub: bucket(i.itemHash) === BUCKETS.subclass,
      plugs: (raw.itemComponents?.sockets?.data?.[i.itemInstanceId]?.sockets || []).map(s => (s.plugHash || 0) >>> 0) }));
}
// Da quello stato alla richiesta che lo rimette.
export const restoreRequest = (character, worn) => ({
  character, items: worn.filter(w => !w.sub).map(w => w.id), restore: Object.fromEntries(worn.filter(w => !w.sub).map(w => [w.id, w.plugs])),
  subclass: worn.filter(w => w.sub).map(w => ({ hash: String(w.hash), at: w.plugs }))[0] || null,
});
// Plug che si rimettono: perk, mod, calibrazione, shader e decori. Il resto (capolavoro, contatori) resta com'è.
const RESTORE = (cat) => PERK_CAT.test(cat) && cat !== 'intrinsics' || cat.startsWith('enhancements.') || cat === TUNING || /shader|skins/.test(cat);

/**
 * request: { character, items: [instanceId], subclass: { hash, plugs: [{ i, hashes: [] }] } | null, mods: [indice statistica],
 *            armorMods: { helmet: [hash], … }, tuning: { helmet: hash, … } }
 *            guns: [{ hash, perks: [hash] }] i perk scelti per le armi
 *          oppure { character, pull: [chiave] } per ritirare oggetti smarriti,
 *          oppure restoreRequest(…) per tornare a com'era,
 *          oppure { character, loadout: indice } per applicare una dotazione del gioco,
 *          oppure { character, snapshot: { index, hashes: [nome, icona, colore] } } per salvarci quello che si ha addosso.
 * Restituisce { steps, problems }: i problemi sono pezzi che non si possono spostare o mod che non entrano.
 */
export function planEquip(store, raw, request) {
  const def = (h) => store.getDef(ITEM, h >>> 0);
  const nameOf = (h) => def(h)?.displayProperties?.name || 'Oggetto';
  const chars = raw.characters?.data || {};
  const target = chars[request.character];
  if (!target) throw Object.assign(new Error('Personaggio non trovato'), { status: 400 });
  const className = (id) => store.getDef('DestinyClassDefinition', chars[id].classHash)?.displayProperties?.name || 'personaggio';
  const instances = raw.itemComponents?.instances?.data || {}, sockets = raw.itemComponents?.sockets?.data || {};

  // Dove si trova ogni oggetto. La mappa si aggiorna mentre si aggiungono i passi, così lo spazio è sempre quello giusto.
  const loc = new Map();
  const put = (it, where, equipped, post = false) => {
    if (!it.itemInstanceId) return;
    const d = def(it.itemHash);
    loc.set(it.itemInstanceId, { id: it.itemInstanceId, hash: it.itemHash, name: d?.displayProperties?.name || '', where, equipped, post,
      bucket: d?.inventory?.bucketTypeHash, tier: d?.inventory?.tierType, classType: d?.classType ?? 3, fixed: !!d?.nonTransferrable,
      power: instances[it.itemInstanceId]?.primaryStat?.value || 0 });
  };
  const stored = (raw.profileInventory?.data?.items || []).filter(i => i.bucketHash === BUCKETS.vault);
  for (const it of stored) put(it, 'vault', false);
  for (const id of Object.keys(chars)) {
    for (const it of raw.characterInventories?.data?.[id]?.items || []) put(it, id, false, it.bucketHash === POSTMASTER);
    for (const it of raw.characterEquipment?.data?.[id]?.items || []) put(it, id, true);
  }
  // Dotazioni del gioco.
  const slots = gameLoadouts(store, raw, request.character);
  const game = request.loadout != null ? slots[request.loadout] : request.snapshot ? slots[request.snapshot.index] : null;
  const KEPT = [...ARMOR, ...WEAPONS, BUCKETS.subclass];
  // Già addosso, con gli stessi perk e mod?
  const wornAs = (l) => l.items.length > 0 && l.items.every(i => !loc.has(i.id) || (loc.get(i.id).where === request.character && loc.get(i.id).equipped && !i.diff.length));
  if (request.snapshot) {
    const looks = loadoutLooks(store), [n, i, c] = request.snapshot.hashes;
    const name = looks.names.find(x => x.hash === n);
    if (!game || !name || !looks.icons.some(x => x.hash === i) || !looks.colors.some(x => x.hash === c)) throw Object.assign(new Error('Dotazione non valida'), { status: 400 });
    const worn = [...loc.values()].filter(l => l.where === request.character && l.equipped && KEPT.includes(l.bucket));
    const same = wornAs(game) && worn.every(l => game.items.some(x => x.id === l.id)) && request.snapshot.hashes.every((h, k) => h === game.hashes[k]);
    return { problems: [], steps: same ? [] : [{ type: 'snapshot', index: game.index, hashes: request.snapshot.hashes.map(Number), character: request.character,
      text: `Salva nello slot ${game.index + 1}, come "${name.v}", quello che ${className(request.character)} ha addosso${game.items.length ? `: sostituisce la dotazione "${game.name}"` : ''}` }] };
  }
  if (request.loadout != null) {
    if (!game?.items.length) throw Object.assign(new Error('Questa dotazione è vuota.'), { status: 400 });
    request = { ...request, items: game.items.map(i => i.id).filter(id => !loc.has(id) || [...ARMOR, ...WEAPONS].includes(loc.get(id).bucket)), subclass: null };
  }
  let vaultCount = stored.length;
  const vaultSize = store.getDef('DestinyInventoryBucketDefinition', BUCKETS.vault)?.itemCount || 1000;
  const room = (bucket) => store.getDef('DestinyInventoryBucketDefinition', bucket)?.itemCount || 10;

  const steps = [], problems = [];
  const wanted = [];
  for (const id of [...new Set(request.items)]) {
    const l = loc.get(id);
    if (!l) { problems.push('Un pezzo della build non è più tra i tuoi oggetti.'); continue; }
    if (![...ARMOR, ...WEAPONS].includes(l.bucket)) { problems.push(`${l.name}: non è un'arma né un'armatura.`); continue; }
    if (l.classType !== 3 && l.classType !== target.classType) { problems.push(`${l.name}: è di un'altra classe.`); continue; }
    if (wanted.some(w => w.bucket === l.bucket)) { problems.push(`${l.name}: c'è già un altro pezzo per lo stesso slot.`); continue; }
    const kind = ARMOR.includes(l.bucket) ? ARMOR : WEAPONS;
    if (l.tier === 6 && wanted.some(w => w.tier === 6 && kind.includes(w.bucket))) { problems.push(`${l.name}: si può avere una sola esotica per tipo.`); continue; }
    wanted.push(l);
  }
  const isWanted = (l) => wanted.includes(l);
  const free = (char, bucket) => [...loc.values()].filter(l => l.where === char && l.bucket === bucket && !l.equipped && !l.post && !isWanted(l));

  // Ritira un oggetto smarrito: finisce sul personaggio che l'ha perso. Se lo slot è pieno, prima gli fa spazio.
  const pull = (l) => {
    if (def(l.hash)?.doesPostmasterPullHaveSideEffects) return 'si può ritirare solo in gioco';
    const here = [...loc.values()].filter(o => o.where === l.where && o.bucket === l.bucket && !o.post);
    let out = null;
    if (here.length >= room(l.bucket)) {
      out = weakest(l.where, l.bucket);
      if (!out) return `${className(l.where)} non ha spazio per ritirarlo`;
      if (vaultCount >= vaultSize) return 'il deposito è pieno';
      transfer(out, true, ', per fare spazio');
    }
    steps.push({ type: 'pull', id: l.id, hash: l.hash >>> 0, count: 1, character: l.where, text: `${l.name}: ritira dagli oggetti smarriti di ${className(l.where)}` });
    l.post = false;
    return null;
  };
  // Slot pieno: va nel deposito il pezzo più debole tra quelli non equipaggiati, lasciando le esotiche per ultime.
  const weakest = (char, bucket) => free(char, bucket).filter(o => !o.fixed).sort((a, b) => (a.tier === 6) - (b.tier === 6) || a.power - b.power)[0];
  const transfer = (l, toVault, why = '') => {
    const char = toVault ? l.where : request.character;
    steps.push({ type: 'transfer', id: l.id, hash: l.hash >>> 0, character: char, toVault,
      text: toVault ? `${l.name}: da ${className(char)} al deposito${why}` : `${l.name}: dal deposito a ${className(char)}` });
    vaultCount += toVault ? 1 : -1;
    l.where = toVault ? 'vault' : char;
  };
  const equip = (list, char, why = '') => {
    if (!list.length) return;
    steps.push({ type: 'equip', ids: list.map(l => l.id), character: char, text: `Equipaggia su ${className(char)}: ${list.map(l => l.name).join(', ')}${why}` });
    for (const l of list) {
      for (const o of loc.values()) if (o.where === char && o.bucket === l.bucket) o.equipped = false;
      l.equipped = true;
    }
  };

  // Porta un pezzo sul personaggio. Restituisce il motivo se non si può, prima di aggiungere passi inutili.
  const bring = (l) => {
    if (l.post) {
      if (l.fixed && l.where !== request.character) return 'non si può spostare';
      const why = pull(l);
      if (why) return why;
    }
    if (l.where === request.character) return null;
    if (l.fixed) return 'non si può spostare';
    let swap = null;
    if (l.equipped) {
      swap = free(l.where, l.bucket).filter(o => o.tier !== 6).sort((a, b) => b.power - a.power)[0];
      if (!swap) return `è addosso a ${className(l.where)}, che non ha un altro pezzo da mettere al suo posto`;
    }
    const here = [...loc.values()].filter(o => o.where === request.character && o.bucket === l.bucket && !o.post);
    let out = null;
    if (here.length >= room(l.bucket)) {
      out = weakest(request.character, l.bucket);
      if (!out) return 'non c\'è spazio sul personaggio';
    }
    if ((out || l.where !== 'vault') && vaultCount >= vaultSize) return 'il deposito è pieno';
    if (swap) equip([swap], l.where, ` (al posto di ${l.name})`);
    if (l.where !== 'vault') transfer(l, true);
    if (out) transfer(out, true, ', per fare spazio');
    transfer(l, false);
    return null;
  };

  // Armi da smontare: si portano sul personaggio finché c'è posto, senza mandare via niente e senza toccare quelle equipaggiate.
  if (request.bring) {
    const full = new Map();
    for (const id of request.bring) {
      const l = loc.get(id);
      if (!l || (l.where === request.character && !l.equipped && !l.post)) continue; // smontata nel frattempo, o già lì
      if (!WEAPONS.includes(l.bucket) || l.equipped || l.post || l.fixed) { problems.push(`${l.name}: resta dov'è.`); continue; }
      const here = [...loc.values()].filter(o => o.where === request.character && o.bucket === l.bucket && !o.post).length;
      if (here >= room(l.bucket)) { full.set(l.bucket, (full.get(l.bucket) || 0) + 1); continue; }
      if (l.where !== 'vault') {
        if (vaultCount >= vaultSize) { problems.push(`${l.name}: è su ${className(l.where)} e il deposito è pieno.`); continue; }
        transfer(l, true);
      }
      transfer(l, false);
    }
    for (const [b, n] of full) problems.push(`${store.getDef('DestinyInventoryBucketDefinition', b)?.displayProperties?.name || 'Slot'}: ${n === 1 ? 'un\'arma non ci sta' : `${n} armi non ci stanno`}, perché ${className(request.character)} ha lo slot pieno.`);
    return { steps, problems };
  }

  if (request.pull) {
    for (const it of (raw.characterInventories?.data?.[request.character]?.items || []).filter(i => i.bucketHash === POSTMASTER && request.pull.includes(lostKey(i)))) {
      const l = loc.get(String(it.itemInstanceId)), name = nameOf(it.itemHash);
      let why = null;
      if (l) why = pull(l);
      else if (def(it.itemHash)?.doesPostmasterPullHaveSideEffects) why = 'si può ritirare solo in gioco';
      else steps.push({ type: 'pull', hash: it.itemHash >>> 0, count: it.quantity || 1, character: request.character, text: `${name}${it.quantity > 1 ? ` ×${it.quantity}` : ''}: ritira dagli oggetti smarriti` });
      if (why) problems.push(`${name}: ${why}.`);
    }
    return { steps, problems };
  }

  const ready = [];
  for (const l of wanted) {
    const why = bring(l);
    if (why) problems.push(`${l.name}: ${why}.`); else ready.push(l);
  }

  // Una dotazione del gioco: i pezzi vanno portati sul personaggio, poi al resto pensa il gioco.
  if (request.loadout != null) {
    if (!wornAs(game)) {
      if (!ready.length) problems.push('Nessun pezzo di questa dotazione si può equipaggiare.');
      else steps.push({ type: 'loadout', index: game.index, character: request.character, text: `Applica la dotazione "${game.name}" su ${className(request.character)}, con i suoi perk e le sue mod` });
    }
    return { steps, problems };
  }

  // Sottoclasse: sta già sul personaggio, si equipaggia e basta.
  let sub = null;
  if (request.subclass) {
    sub = [...loc.values()].find(l => l.where === request.character && l.bucket === BUCKETS.subclass && (l.hash >>> 0) === (Number(request.subclass.hash) >>> 0));
    if (!sub) problems.push(`${nameOf(request.subclass.hash)}: non è sbloccata su questo personaggio.`);
  }

  // Un'esotica per tipo: se quella addosso è in un altro slot, prima va sostituita con un pezzo non esotico.
  const before = [];
  const exotics = ready.filter(l => l.tier === 6 && !l.equipped).filter(l => {
    const kind = ARMOR.includes(l.bucket) ? ARMOR : WEAPONS;
    const worn = [...loc.values()].find(o => o.where === request.character && o.equipped && o.tier === 6 && kind.includes(o.bucket) && o.bucket !== l.bucket);
    if (!worn || ready.some(r => r.bucket === worn.bucket)) return true;
    const swap = free(request.character, worn.bucket).filter(o => o.tier !== 6).sort((a, b) => b.power - a.power)[0];
    if (swap) { before.push(swap); return true; }
    problems.push(`${l.name}: hai addosso ${worn.name} e nessun pezzo non esotico da mettere al suo posto.`);
    return false;
  });
  equip([...(sub && !sub.equipped ? [sub] : []), ...before, ...ready.filter(l => l.tier !== 6 && !l.equipped)], request.character);
  equip(exotics, request.character);

  const plug = (l, socket, hash) => steps.push({ type: 'plug', id: l.id, character: request.character, socket, plug: hash >>> 0, text: `${l.name}: inserisci ${nameOf(hash)}` });

  // Super, abilità, aspetti e poi frammenti (gli slot dei frammenti dipendono dagli aspetti, che hanno indici più bassi).
  if (sub) {
    const current = sockets[sub.id]?.sockets || [];
    const groups = (store.item(sub.hash >>> 0)?.sockets || []).flatMap(c => c.sockets)
      .map(s => ({ ...s, idx: s.indexes || [s.index] })).sort((a, b) => a.idx[0] - b.idx[0]);
    let slots = 0;
    for (const g of groups) {
      const at = request.subclass.at;
      const ask = at ? { hashes: g.idx.map(i => at[i]).filter(Boolean) } : (request.subclass.plugs || []).find(p => g.idx.includes(Number(p.i)));
      if (!ask) continue;
      const allowed = new Map(g.plugs.map(p => [String(p.hash), p]));
      let want = [...new Set(ask.hashes.map(String))].filter(h => allowed.has(h));
      slots += want.reduce((s, h) => s + (allowed.get(h).cap || 0), 0);
      const usable = g.limit === 'cap' ? g.idx.slice(0, slots) : g.idx;
      want = want.slice(0, usable.length);
      const has = (i) => String((current[i]?.plugHash || 0) >>> 0);
      const spare = usable.filter(i => !want.includes(has(i)));
      const inPlace = new Set(usable.map(has));
      for (const h of want.filter(h => !inPlace.has(h))) plug(sub, spare.shift(), Number(h));
    }
  }

  // Perk scelti per le armi: si possono attivare solo quelli che la tua copia ha.
  const choices = perkPlugs(store, raw);
  for (const g of request.guns || []) {
    const l = ready.find(x => WEAPONS.includes(x.bucket) && x.name === nameOf(g.hash));
    if (!l) continue;
    const list = sockets[l.id]?.sockets || [], missing = [];
    const pairs = (builderWeapon(store, g.hash)?.columns || []).flatMap(c => c.plugs);
    for (const h of g.perks) {
      const p = pairs.find(x => x.hash === h || x.enhanced === h), name = nameOf(h);
      const fits = (x) => String(x >>> 0) === h || (p && [p.hash, p.enhanced].includes(String(x >>> 0))) || nameOf(x) === name;
      if (list.some(s => s.plugHash && s.isEnabled !== false && fits(s.plugHash))) continue;
      const spot = Object.entries(choices[l.id] || {}).map(([i, hs]) => [Number(i), hs.find(fits)]).find(([, x]) => x);
      if (spot) plug(l, spot[0], Number(spot[1])); else missing.push(name);
    }
    if (missing.length) problems.push(`${l.name}: la tua copia non ha ${missing.join(', ')}.`);
  }

  // Ritorno a com'era: si rimettono i plug cambiati, prima quelli che liberano energia.
  for (const l of request.restore ? ready : []) {
    const now = sockets[l.id]?.sockets || [], cost = (h) => def(h)?.plug?.energyCost?.energyCost || 0;
    const back = (request.restore[l.id] || []).map((h, i) => ({ i, h, now: (now[i]?.plugHash || 0) >>> 0 }))
      .filter(x => x.h && x.now && x.h !== x.now && RESTORE(def(x.h)?.plug?.plugCategoryIdentifier || ''));
    for (const x of back.sort((a, b) => (cost(a.h) - cost(a.now)) - (cost(b.h) - cost(b.now)))) {
      steps.push({ type: 'plug', id: l.id, character: request.character, socket: x.i, plug: x.h, text: /vuot/i.test(nameOf(x.h)) ? `${l.name}: togli ${nameOf(x.now)}` : `${l.name}: rimetti ${nameOf(x.h)}` });
    }
  }

  // Mod delle armature. Per ogni pezzo: prima si decide cosa resta e cosa entra, poi si mettono in fila i cambi
  // partendo da quelli che liberano energia, così il gioco non rifiuta mai un inserimento per energia insufficiente.
  const catalog = armorMods(store);
  const energyOf = (h) => def(h)?.plug?.energyCost?.energyCost || 0;
  // Gli insiemi di plug del profilo dicono quali mod sono sbloccate, comprese quelle scontate dal manufatto. Il profilo di prova non li ha.
  const usable = new Map();
  for (const part of [raw.profilePlugSets?.data, raw.characterPlugSets?.data?.[request.character]]) {
    for (const list of Object.values(part?.plugs || {})) for (const p of list) if (p.canInsert && p.enabled) usable.set(p.plugItemHash >>> 0, true);
  }
  const armor = ready.filter(l => ARMOR.includes(l.bucket)).map(l => {
    const list = sockets[l.id]?.sockets || [], slot = SLOT_OF[l.bucket];
    const at = (cat) => list.map((s, i) => ({ i, now: (s.plugHash || 0) >>> 0 })).filter(s => s.now && def(s.now)?.plug?.plugCategoryIdentifier === cat && !/bloccat/i.test(nameOf(s.now)));
    const general = at(GENERAL_MOD)[0] || null, combat = at(MOD_CATEGORY[slot]), e = instances[l.id]?.energy;
    // Energia occupata da altro (per esempio mod delle incursioni): non si tocca.
    const other = Math.max(0, (e?.energyUsed || 0) - [general, ...combat].reduce((a, s) => a + (s ? energyOf(s.now) : 0), 0));
    return { l, slot, general, combat, room: (e?.energyCapacity || 0) - other, want: [] };
  });
  for (const [slot, hashes] of Object.entries(request.armorMods || {})) {
    if (!hashes?.length) continue;
    const a = armor.find(x => x.slot === slot);
    if (!a) { problems.push(`Mod scelte per lo slot ${store.getDef('DestinyInventoryBucketDefinition', BUCKETS[slot])?.displayProperties?.name || slot}: nella build manca il pezzo su cui metterle.`); continue; }
    let left = a.room;
    for (const h of hashes) {
      const m = catalog[slot].find(x => x.hashes.includes(String(h)));
      if (!m) continue;
      // La versione più economica che il giocatore può inserire; senza dati sullo sblocco, quella normale.
      const best = usable.size ? m.hashes.map(Number).filter(x => usable.has(x) || a.combat.some(s => s.now === x)).sort((x, y) => energyOf(x) - energyOf(y))[0] : Number(m.hash);
      if (best === undefined) problems.push(`${m.name}: non l'hai ancora sbloccata.`);
      else if (a.want.length >= a.combat.length) problems.push(`${m.name}: ${a.l.name} non ha un alloggiamento libero.`);
      else if (energyOf(best) > left) problems.push(`${m.name}: ${a.l.name} non ha abbastanza energia (ne servono ${energyOf(best)}, ne ${left === 1 ? 'resta' : 'restano'} ${left}).`);
      else { a.want.push(best); left -= energyOf(best); }
    }
  }
  // Calibrazione delle armature di livello 5: non costa energia, ma ogni pezzo accetta solo la sua statistica.
  const allowed = tuningPlugs(store, raw);
  for (const [slot, hash] of Object.entries(request.tuning || {})) {
    const a = armor.find(x => x.slot === slot), mod = tuningMods(store)[hash];
    if (!a || !mod) continue;
    const i = (sockets[a.l.id]?.sockets || []).findIndex(s => s.plugHash && s.isEnabled !== false && def(s.plugHash)?.plug?.plugCategoryIdentifier === TUNING);
    const now = i < 0 ? null : String(sockets[a.l.id].sockets[i].plugHash >>> 0);
    if (now === hash) continue;
    if (i < 0 || !allowed[a.l.id]?.includes(hash)) problems.push(`${a.l.name}: non accetta la calibrazione "${mod.name}".`);
    else plug(a.l, i, Number(hash));
  }
  // Mod da +10: una per pezzo, dove resta energia. Sui pezzi senza mod scelte si contano anche quelle già montate, che non si toccano.
  const sum = (l) => l.reduce((x, h) => x + energyOf(h), 0);
  const mods = [...(request.mods || [])];
  const spots = armor.filter(a => a.general).map(a => ({ a, spare: a.room - sum(a.want.length ? a.want : a.combat.map(s => s.now)) }));
  const take = (s, h) => { s.a.stat = h; spots.splice(spots.indexOf(s), 1); };
  for (const s of [...spots]) {
    const i = mods.findIndex(m => STAT_MODS[m] === s.a.general.now);
    if (i >= 0 && s.spare >= energyOf(s.a.general.now)) { mods.splice(i, 1); take(s, s.a.general.now); } // c'è già
  }
  for (const m of mods) {
    const s = spots.filter(x => x.spare >= energyOf(STAT_MODS[m])).sort((x, y) => x.spare - y.spare)[0];
    if (!s) { problems.push(`${nameOf(STAT_MODS[m])}: nessun pezzo ha abbastanza energia libera, togli una mod in gioco.`); continue; }
    take(s, STAT_MODS[m]);
  }
  for (const a of armor) {
    if (!a.want.length && !a.stat) continue;
    const next = new Map(), missing = [...a.want];
    for (const s of a.combat) { const i = missing.indexOf(s.now); if (i >= 0) { next.set(s.i, s.now); missing.splice(i, 1); } }
    // Le mod nuove entrano prima negli alloggiamenti vuoti, poi al posto di quelle non scelte.
    for (const s of a.combat.filter(s => !next.has(s.i)).sort((x, y) => energyOf(x.now) - energyOf(y.now))) next.set(s.i, missing.length ? missing.shift() : s.now);
    if (a.general) next.set(a.general.i, a.stat || a.general.now);
    // Troppa energia: si svuotano le mod che non fanno parte della build, dalla più cara.
    const chosen = [...a.want, ...(a.stat ? [a.stat] : [])];
    const extra = [...next].filter(([, h]) => { const i = chosen.indexOf(h); if (i >= 0) { chosen.splice(i, 1); return false; } return energyOf(h) > 0; })
      .sort((x, y) => energyOf(y[1]) - energyOf(x[1]));
    while (sum([...next.values()]) > a.room && extra.length) {
      const [i] = extra.shift();
      next.set(i, def(a.l.hash)?.sockets?.socketEntries?.[i]?.singleInitialItemHash >>> 0);
    }
    const now = new Map([a.general, ...a.combat].filter(Boolean).map(s => [s.i, s.now]));
    const changes = [...next].filter(([i, h]) => h && h !== now.get(i)).sort((x, y) => (energyOf(x[1]) - energyOf(now.get(x[0]))) - (energyOf(y[1]) - energyOf(now.get(y[0]))));
    for (const [i, h] of changes) {
      if (energyOf(h) || a.want.includes(h)) plug(a.l, i, h); // anche le mod che costano 0
      else steps.push({ type: 'plug', id: a.l.id, character: request.character, socket: i, plug: h, text: `${a.l.name}: togli ${nameOf(now.get(i))}, per fare spazio` });
    }
  }
  return { steps, problems };
}

// ---------- esecuzione ----------

const MESSAGES = {
  5: 'le API di Bungie sono in manutenzione',
  99: 'accesso scaduto: accedi di nuovo',
  1623: 'oggetto non trovato: forse l\'hai spostato in gioco',
  1634: 'devi essere in orbita, in uno spazio sociale o fuori dal gioco',
  1639: 'non l\'hai ancora sbloccato',
  1641: 'hai già addosso un\'altra esotica dello stesso tipo',
  1642: 'non c\'è spazio',
  1656: 'è equipaggiato',
  1660: 'non si può spostare',
  1671: 'devi essere in orbita, in uno spazio sociale o fuori dal gioco',
  1675: 'mancano i materiali',
  1678: 'il gioco non permette questo cambio',
  2105: 'la tua app Bungie non ha il permesso di spostare ed equipaggiare: attivalo e rifai l\'accesso',
  2108: 'la tua app Bungie non ha il permesso di spostare ed equipaggiare: attivalo e rifai l\'accesso',
};
const reason = (code, fallback) => MESSAGES[code] || fallback || `errore di Bungie ${code}`;
const THROTTLE = new Set([31, 35, 36, 37, 51, 57, 1672]);
const STOP = new Set([5, 99, 2105, 2108]); // inutile continuare
const PLACE = new Set([1634, 1671]);       // il personaggio è in attività: equipaggiare e inserire falliranno tutti
const DONE = new Set([1632, 1679]);        // era già così
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

async function action(session, path, body, pause) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await bungie(session, `/Platform/Destiny2/Actions/${path.includes('/') ? path : `Items/${path}`}/`, { ...body, membershipType: session.membership.membershipType });
    } catch (e) {
      if (DONE.has(e.code)) return null;
      if (!THROTTLE.has(e.code) || attempt >= 2) throw e;
      await sleep(Math.min(10, e.throttle || 1) * 1000 + pause);
    }
  }
}

// Esegue i passi uno alla volta. onStep(indice, { ok, message }) riporta l'esito di ognuno.
export async function runPlan(session, steps, onStep, pause = PAUSE_MS) {
  const failed = new Set();
  let stop = null, place = null;
  for (const [n, s] of steps.entries()) {
    if (stop) { onStep(n, { ok: false, skipped: true, message: `saltato: ${stop}` }); continue; }
    if (place && !['transfer', 'pull'].includes(s.type)) { onStep(n, { ok: false, skipped: true, message: `saltato: ${place}` }); continue; }
    if (s.id && failed.has(s.id)) { onStep(n, { ok: false, skipped: true, message: 'saltato: un passo precedente su questo pezzo non è riuscito' }); continue; }
    try {
      if (s.type === 'transfer') {
        await action(session, 'TransferItem', { itemReferenceHash: s.hash, stackSize: 1, transferToVault: s.toVault, itemId: s.id, characterId: s.character }, pause);
        onStep(n, { ok: true });
      } else if (s.type === 'pull') {
        await action(session, 'PullFromPostmaster', { itemReferenceHash: s.hash, stackSize: s.count, itemId: s.id || '0', characterId: s.character }, pause);
        onStep(n, { ok: true });
      } else if (s.type === 'loadout' || s.type === 'snapshot') {
        const look = s.hashes && { nameHash: s.hashes[0], iconHash: s.hashes[1], colorHash: s.hashes[2] };
        await action(session, look ? 'Loadouts/SnapshotLoadout' : 'Loadouts/EquipLoadout', { loadoutIndex: s.index, characterId: s.character, ...look }, pause);
        onStep(n, { ok: true });
      } else if (s.type === 'plug') {
        await action(session, 'InsertSocketPlugFree', { plug: { socketIndex: s.socket, socketArrayType: 0, plugItemHash: s.plug }, itemId: s.id, characterId: s.character }, pause);
        onStep(n, { ok: true });
      } else {
        const ids = s.ids.filter(id => !failed.has(id));
        const r = ids.length ? await action(session, 'EquipItems', { itemIds: ids, characterId: s.character }, pause) : null;
        const bad = (r?.equipResults || []).filter(x => x.equipStatus !== 1);
        for (const b of bad) failed.add(String(b.itemInstanceId));
        const lost = s.ids.length - ids.length + bad.length;
        const why = [...new Set(bad.map(b => reason(b.equipStatus)))];
        if (bad.length && bad.every(b => PLACE.has(b.equipStatus))) place = why[0];
        onStep(n, lost ? { ok: false, message: `${lost} su ${s.ids.length} non equipaggiati${why.length ? `: ${why.join('; ')}` : ''}` } : { ok: true });
      }
    } catch (e) {
      const message = reason(e.code, e.message);
      if (STOP.has(e.code) || e.status === 401) stop = message;
      if (PLACE.has(e.code) && !['transfer', 'pull'].includes(s.type)) place = message;
      for (const id of s.ids || (s.id ? [s.id] : [])) failed.add(id);
      onStep(n, { ok: false, message });
    }
    await sleep(pause);
  }
  return { blocked: !!(stop || place) };
}
