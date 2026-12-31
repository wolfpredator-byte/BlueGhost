// La Partitura: raccoglie quello che serve al motore. Con l'accesso (o il profilo di prova) usa i pezzi posseduti, altrimenti il catalogo.
import { makePiece, KIT } from './partitura-engine.js';

const ITEM = 'DestinyInventoryItemDefinition';
const EL = [[/\barco\b/, 'arco'], [/solar/, 'solare'], [/vuoto/, 'vuoto'], [/stasi/, 'stasi'], [/telascura/, 'telascura']];
const elementOf = (t = '') => EL.find(([re]) => re.test(t.toLowerCase()))?.[1] || '';

/** get: (percorso) => dati di /api. Torna { subs, exotics, guns, base, armor, owned }. */
export async function gather(get, cls, profile, usage = {}) {
  const many = async (path, ids, size) => { const u = [...new Set(ids.map(String))], jobs = []; for (let i = 0; i < u.length; i += size) jobs.push(get(`${path}?ids=${u.slice(i, i + size).join(',')}`)); return Object.assign({}, ...await Promise.all(jobs)); };
  const base = await get(`builder?cls=${cls}`), defs = await Promise.all(base.subclasses.map(s => get(`def/${ITEM}/${s.id}`)));
  const plugsOf = (d) => (d.item?.sockets || []).flatMap(c => c.sockets.map(s => ({ ...s, cat: c.category || c.name })));
  // L'abilità di serie di ogni casella non è nell'elenco delle alternative (es. Martello volante): sta solo nella definizione grezza.
  const lack = defs.flatMap(d => plugsOf(d).filter(s => ['ABILITÀ', 'SUPER'].includes(s.cat)).map(s => ({ s, h: String((d.def?.sockets?.socketEntries?.[s.index]?.singleInitialItemHash || 0) >>> 0) })).filter(x => x.h !== '0' && !x.s.plugs.some(p => String(p.hash) === x.h)));
  const extra = new Map(await Promise.all([...new Set(lack.map(x => x.h))].map(async h => [h, (await get(`def/${ITEM}/${h}`).catch(() => null))?.def])));
  const added = new Map(); // (sottoclasse, casella) → abilità di serie
  defs.forEach((d, n) => plugsOf(d).forEach(s => { const h = String((d.def?.sockets?.socketEntries?.[s.index]?.singleInitialItemHash || 0) >>> 0), x = extra.get(h), v = x?.displayProperties; if (['ABILITÀ', 'SUPER'].includes(s.cat) && v?.name && !s.plugs.some(p => String(p.hash) === h)) added.set(`${n}:${s.index}`, { hash: h, name: v.name, icon: v.icon, description: v.description, type: x.itemTypeDisplayName }); }));
  const kw = await many('kwfor', defs.flatMap(d => plugsOf(d).flatMap(s => s.plugs.map(p => p.hash))).concat([...added.values()].map(p => p.hash)), 80);

  // ---------- sottoclassi ----------
  const subs = base.subclasses.map((s, n) => {
    const socks = plugsOf(defs[n]).map(x => added.has(`${n}:${x.index}`) ? { ...x, plugs: [added.get(`${n}:${x.index}`), ...x.plugs] } : x), prism = /prismatic/i.test(s.name);
    const at = (cat, i = null) => socks.filter(x => x.cat === cat && (i == null || x.index === i));
    const make = (sock, kind) => (sock?.plugs || []).map(p => makePiece({ id: String(p.hash), kind, name: p.name, icon: p.icon, text: p.effect || p.description || '', kws: kw[p.hash] || [], el: elementOf(p.type), cap: p.cap || 0, stats: p.stats || null,
      sum: Object.values(p.stats || {}).reduce((a, x) => a + x, 0) }));
    const out = { id: s.id, name: s.name, icon: s.icon, image: s.image, prism, class: make(at('ABILITÀ', 0)[0], 'class'), move: make(at('ABILITÀ', 1)[0], 'move'), super: make(at('SUPER')[0], 'super'), melee: make(at('ABILITÀ', 3)[0], 'melee'), grenade: make(at('ABILITÀ', 4)[0], 'grenade'),
      aspects: make(at('NATURE')[0], 'aspect'), fragments: make(at('FRAMMENTI')[0], 'fragment'),
      at: { class: 0, move: 1, super: 2, melee: 3, grenade: 4, aspects: at('NATURE')[0]?.indexes || [], fragments: at('FRAMMENTI')[0]?.indexes || [], fixed: at('TRASCENDENZA').map(x => `${x.index}:${x.plugs[0]?.hash}`) } };
    const seen = {}; for (const k of [...KIT, 'aspects']) for (const p of out[k]) if (p.el) seen[p.el] = (seen[p.el] || 0) + 1;
    out.elements = prism ? Object.keys(seen) : [Object.entries(seen).sort((a, b) => b[1] - a[1])[0]?.[0]].filter(Boolean);
    out.super.forEach(p => { p.el ||= out.elements[0] || ''; });
    return out;
  });
  // I nomi delle abilità, per capire quali esotiche vivono di una sola.
  const names = [...new Set(subs.flatMap(s => [...KIT.flatMap(k => s[k]), ...s.aspects].map(p => p.name)))].filter(n => n.length > 5);
  const named = (text) => { const t = text.toLowerCase(); return names.filter(n => t.includes(n.split(/[:]| - /)[0].toLowerCase())); };

  // ---------- quello che possiedi ----------
  const mine = !profile ? null : [...profile.vault, ...profile.characters.flatMap(c => [...c.weapons, ...c.armor, ...c.carried])];
  const info = new Map(base.exoticArmor.map(e => [e.name, e])), spirit = new Map(base.spirits.map(s => [String(s.hash), s]));
  const seen = new Set(), exotics = [];
  for (const it of mine ? mine.filter(x => x.itemType === 2 && x.tierType === 6 && (x.classType === cls || x.classType === 3)) : base.exoticArmor) {
    const e = info.get(it.name), own = (it.perks || []).map(p => spirit.get(String(p.hash))).filter(Boolean);
    const fx = e?.effect?.length ? e.effect : own.map(s => ({ name: s.name, text: s.description })), text = fx.map(x => x.text).join('\n'), key = `${it.name}${own.map(s => s.hash).join()}`;
    if (!text || seen.has(key)) continue; seen.add(key);
    exotics.push(makePiece({ id: own.length ? `${it.instanceId}` : String(it.hash || it.id), hash: String(it.hash || it.id), kind: 'exotic', name: it.name, icon: it.icon, text, slot: it.slot || e?.slot, named: named(text), spirits: own.map(s => String(s.hash)), effect: fx.map(x => x.name).join(' e ') }));
  }
  const fx = new Map(base.exoticWeapons.map(e => [e.name, (e.effect || []).map(x => x.text).join('\n')]));
  let raw = mine?.filter(x => x.itemType === 3 && ['kinetic', 'energy', 'power'].includes(x.slot));
  if (!raw) raw = [...base.exoticWeapons, ...(await get('search?sec=armi&tier=5&dedupe=1&limit=200&sort=index')).rows].map(x => ({ ...x, hash: x.id, type: x.type_name, tierType: x.tier_type }));
  const perkIds = raw.flatMap(g => (g.perks || []).map(p => p.hash));
  const [facts, texts] = await Promise.all([many('weapon-info', raw.map(g => g.hash), 200), many('perk-info', perkIds, 200)]), top = Math.max(0, ...raw.map(g => g.power || 0));
  const BUCKET = { 1498876634: 'kinetic', 2465295065: 'energy', 953998645: 'power' };
  const guns = raw.map(g => {
    const exotic = g.tierType === 6, perks = (g.perks || []).map(p => ({ hash: String(p.hash), name: p.name, icon: p.icon, cat: p.cat, text: ['frames', 'intrinsics'].includes(p.cat) ? texts[p.hash]?.text || '' : '' }));
    const text = [exotic ? fx.get(g.name) || '' : '', ...perks.map(p => p.text)].filter(Boolean).join('\n'), f = facts[g.hash] || {};
    return makePiece({ id: String(g.instanceId || g.hash), hash: String(g.hash), kind: 'arma', name: g.name, icon: g.icon, type: g.type, slot: g.slot || BUCKET[g.bucket] || (f.ammo === 3 ? 'power' : f.element === 'cinetica' || ['stasi', 'telascura'].includes(f.element) ? 'kinetic' : 'energy'),
      ...f, el: f.element, exotic, text, perks: exotic ? [{ name: 'Effetto esotico', text: fx.get(g.name) || '' }, ...perks.filter(p => p.cat !== 'intrinsics')] : perks, grade: g.grade?.g, tier: g.gearTier || 0, power: g.power || 0, behind: top - (g.power || top), use: usage[g.name] || 0 });
  });
  return { subs, exotics, guns, base, named, owned: !!mine };
}
