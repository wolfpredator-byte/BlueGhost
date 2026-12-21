// Equipaggiare una build dal sito. Due tempi: planEquip() prepara l'elenco dei passi, che il giocatore vede e conferma;
// runPlan() esegue esattamente quei passi. Niente viene mai smontato: l'API di Bungie non lo permette.
// Azioni usate (permesso MoveEquipDestinyItems): TransferItem, EquipItems, InsertSocketPlugFree (solo plug gratuiti e reversibili).
import { bungie } from './auth.js';
import { ARMOR_STATS, BUCKETS } from './player.js';

const ITEM = 'DestinyInventoryItemDefinition';
const POSTMASTER = 215593132;
const GENERAL_MOD = 'enhancements.v2_general';
// Mod da +10, nell'ordine di ARMOR_STATS: Armi, Salute, Classe, Granata, Super, Corpo a corpo.
const STAT_MODS = [4183296050, 1180408010, 4204488676, 1435557120, 2724608735, 4287799666];
const ARMOR = ['helmet', 'arms', 'chest', 'legs', 'classItem'].map(k => BUCKETS[k]);
const WEAPONS = ['kinetic', 'energy', 'power'].map(k => BUCKETS[k]);
const PAUSE_MS = 150;

/**
 * request: { character, items: [instanceId], subclass: { hash, plugs: [{ i, hashes: [] }] } | null, mods: [indice statistica] }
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
    if (l.where === request.character && !l.post) return null;
    if (l.post) return 'è tra gli oggetti smarriti: ritiralo prima in gioco';
    if (l.fixed) return 'non si può spostare';
    let swap = null;
    if (l.equipped) {
      swap = free(l.where, l.bucket).filter(o => o.tier !== 6).sort((a, b) => b.power - a.power)[0];
      if (!swap) return `è addosso a ${className(l.where)}, che non ha un altro pezzo da mettere al suo posto`;
    }
    const here = [...loc.values()].filter(o => o.where === request.character && o.bucket === l.bucket && !o.post);
    let out = null;
    if (here.length >= room(l.bucket)) {
      // Slot pieno: va nel deposito il pezzo più debole tra quelli non equipaggiati, lasciando le esotiche per ultime.
      out = free(request.character, l.bucket).filter(o => !o.fixed).sort((a, b) => (a.tier === 6) - (b.tier === 6) || a.power - b.power)[0];
      if (!out) return 'non c\'è spazio sul personaggio';
    }
    if ((out || l.where !== 'vault') && vaultCount >= vaultSize) return 'il deposito è pieno';
    if (swap) equip([swap], l.where, ` (al posto di ${l.name})`);
    if (l.where !== 'vault') transfer(l, true);
    if (out) transfer(out, true, ', per fare spazio');
    transfer(l, false);
    return null;
  };

  const ready = [];
  for (const l of wanted) {
    const why = bring(l);
    if (why) problems.push(`${l.name}: ${why}.`); else ready.push(l);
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
      const ask = (request.subclass.plugs || []).find(p => g.idx.includes(Number(p.i)));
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

  // Mod da +10: una per pezzo, dove c'è l'energia. Si tocca solo l'alloggiamento della mod generale.
  const mods = [...(request.mods || [])];
  const spots = ready.filter(l => ARMOR.includes(l.bucket)).map(l => {
    const list = sockets[l.id]?.sockets || [];
    const socket = list.findIndex(s => s.plugHash && def(s.plugHash)?.plug?.plugCategoryIdentifier === GENERAL_MOD);
    if (socket < 0) return null;
    const now = list[socket].plugHash >>> 0, e = instances[l.id]?.energy;
    return { l, socket, now, spare: (e?.energyCapacity || 0) - (e?.energyUsed || 0) + (def(now)?.plug?.energyCost?.energyCost || 0) };
  }).filter(Boolean);
  for (const s of [...spots]) {
    const i = mods.findIndex(m => STAT_MODS[m] === s.now);
    if (i >= 0) { mods.splice(i, 1); spots.splice(spots.indexOf(s), 1); } // c'è già
  }
  for (const m of mods) {
    const cost = def(STAT_MODS[m])?.plug?.energyCost?.energyCost ?? 3;
    const s = spots.filter(x => x.spare >= cost).sort((a, b) => a.spare - b.spare)[0];
    if (!s) { problems.push(`${nameOf(STAT_MODS[m])}: nessun pezzo ha abbastanza energia libera, togli una mod in gioco.`); continue; }
    spots.splice(spots.indexOf(s), 1);
    plug(s.l, s.socket, STAT_MODS[m]);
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
      return await bungie(session, `/Platform/Destiny2/Actions/Items/${path}/`, { ...body, membershipType: session.membership.membershipType });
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
    if (place && s.type !== 'transfer') { onStep(n, { ok: false, skipped: true, message: `saltato: ${place}` }); continue; }
    if (s.type !== 'equip' && failed.has(s.id)) { onStep(n, { ok: false, skipped: true, message: 'saltato: un passo precedente su questo pezzo non è riuscito' }); continue; }
    try {
      if (s.type === 'transfer') {
        await action(session, 'TransferItem', { itemReferenceHash: s.hash, stackSize: 1, transferToVault: s.toVault, itemId: s.id, characterId: s.character }, pause);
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
      if (PLACE.has(e.code) && s.type !== 'transfer') place = message;
      for (const id of s.ids || [s.id]) failed.add(id);
      onStep(n, { ok: false, message });
    }
    await sleep(pause);
  }
  return { blocked: !!(stop || place) };
}
