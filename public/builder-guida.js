// Creazione guidata di una build (#/b-guida?passo=…&<la build>): otto passi, ognuno con il suo traguardo, i pezzi consigliati
// tra i tuoi con il perché, e una correzione pronta per ogni traguardo mancato. Alla fine si apre il Builder con tutto dentro.
// La build sta nell'indirizzo con le stesse chiavi del Builder (viewBuilder in app.js): si passa dall'uno all'altro senza perdere niente.
// I voti e i traguardi sono in guide-rules.js, le regole di fondo in build-rules.js.
import { USES, NEEDS, THREATS, SETS, SOURCE, needsFor, goals as goalStats, suggestMods, rolesOf, ROLE_LABEL } from './build-rules.js';
import { stepsFor, SLOTS, STAT_NAMES, PIECES, pieceGoal, goalsOf, bestTrio, trioScore, rateWeapon, weaponFix, ratePiece, proposeSub, rateExotic, namesAbility, linksOf, suitsText, CHAMPIONS, modTrouble, rateArt, rateBonus, lackCost, fillArt, artHint, honest } from './guide-rules.js';
import { trueKws, forSuper } from './perk-needs.js';
import { sceneOf, kwsIn } from './keyword-marks.js';
import { flowsOf, rateFlows, distinct } from './perk-flows.js';
import { closest } from './expert-builds.js';
import { SET_MAX, pieceRoom, archetypeText, nextPiece } from './gear-rules.js';
import { betterSet } from './armor-optimizer.js';
import { rememberBuild } from './upgrade-watch.js';

const SLOT_NAME = { kinetic: 'Cinetica', energy: 'Energetica', power: 'Pesante' };
const ENERGY = 10, STAT_MOD = 3;
const ELEMENT = { Cinetico: 'cinetica', Arco: 'arco', Solare: 'solare', Vuoto: 'vuoto', Stasi: 'stasi', Telascura: 'telascura' };
const cache = new Map(); // i dati del gioco non cambiano tra un passo e l'altro

export async function viewGuide(params, ctx) {
  const BANCO = ctx.look === 'banco', ROUTE = BANCO ? '#/b-banco' : '#/b-guida'; // il banco: stessa guida, raccontata come una costruzione
  const { $app, esc, img, ITEM_TBL, ARMOR_SLOTS, BUILD_CLASSES } = ctx;
  const get = (p) => { if (!cache.has(p)) cache.set(p, ctx.api(p).catch(e => { cache.delete(p); throw e; })); return cache.get(p); };
  $app.innerHTML = '<div class="loading">Preparo la creazione guidata…</div>';
  const profile = await ctx.profileOrNull();
  const cls = ['0', '1', '2'].includes(params.get('c')) ? Number(params.get('c')) : (profile?.characters[0]?.classType ?? 1);
  const data = await get(`builder?cls=${cls}`);
  const defs = await Promise.all(data.subclasses.map(s => get(`def/${ITEM_TBL}/${s.id}`).then(d => d.item)));
  if (ctx.stale()) return;

  // ---------- quello che possiedi ----------
  const mine = !profile ? [] : [...profile.vault, ...profile.characters.flatMap(c => [...c.weapons, ...c.armor, ...c.carried])];
  const ownedGuns = mine.filter(it => it.itemType === 3 && it.instanceId && SLOTS.includes(it.slot));
  const ids = [...new Set(ownedGuns.map(it => it.hash))], info = {};
  for (let i = 0; i < ids.length; i += 200) Object.assign(info, await get(`weapon-info?ids=${ids.slice(i, i + 200).join(',')}`));
  const armor = ctx.ownedArmorOf(profile, cls), ownedNames = new Set(mine.map(it => it.name));
  // Un'arma per la guida: quello che serve ai voti, più la copia (it) da cui arriva.
  const exoticByName = new Map(data.exoticWeapons.map(e => [e.name, e]));
  const topPower = Math.max(0, ...ownedGuns.map(it => it.power || 0));
  const asGun = (it) => { const e = it.tierType === 6 && exoticByName.get(it.name);
    return { key: it.instanceId, id: e?.id || it.hash, name: it.name, icon: it.icon, slot: it.slot, type: it.type, ...info[it.hash], exotic: it.tierType === 6, effect: e?.effect,
      element: info[it.hash]?.element || ELEMENT[it.element] || '', grade: it.grade?.g, tier: it.gearTier || 0, power: it.power || 0, top: topPower, it, perks: it.perks || [] }; };
  const fromCatalog = (e) => ({ key: `c${e.id}`, id: e.id, name: e.name, icon: e.icon, slot: e.slot, type: e.type_name, sub: e.sub, ammo: e.ammo, element: e.element, frame: e.frame, stops: e.stops, exotic: true, effect: e.effect, perks: [] });
  // Senza accesso si ragiona sulle esotiche del gioco; le altre si cercano per nome.
  const pool = profile ? ownedGuns.map(asGun) : data.exoticWeapons.map(fromCatalog);

  // ---------- parole chiave ----------
  const kw = {};
  const loadKw = async (list) => { const need = [...new Set(list.map(String))].filter(h => /^\d+$/.test(h) && !kw[h]); const parts = [];
    for (let i = 0; i < need.length; i += 80) parts.push(get(`kwfor?ids=${need.slice(i, i + 80).join(',')}`)); for (const r of await Promise.all(parts)) Object.assign(kw, r); };

  // ---------- sottoclassi ----------
  const elementOf = (type = '') => (/(ad arco|solar|da vuoto|da stasi|da telascura|dell'arco|del vuoto|della stasi|della telascura)/i.exec(type)?.[1] || '').toLowerCase();
  const EL = [[/arco/, 'arco'], [/solar/, 'solare'], [/vuoto/, 'vuoto'], [/stasi/, 'stasi'], [/telascura/, 'telascura']];
  const toEl = (t) => EL.find(([re]) => re.test(elementOf(t)))?.[1] || '';
  const subs = data.subclasses.map((s, i) => {
    const sockets = defs[i].sockets.flatMap(c => c.sockets).filter(x => ctx.pickable(defs[i], x)).map(x => ({ k: ctx.sockKey(x), count: x.count || 1, limit: x.limit, initial: x.initial, indexes: (x.indexes || [x.index]).map(String),
      plugs: x.plugs.map(p => ({ ...p, description: p.effect || p.description, stats: ctx.ARMOR_STATS.map(h => p.stats?.[h] || 0) })) }));
    const all = sockets.flatMap(x => x.plugs), prism = all.some(p => /prismatic/i.test(p.type || ''));
    const els = [...new Set(all.map(p => toEl(p.type)).filter(Boolean))];
    return { id: s.id, name: s.name, icon: s.icon, image: s.image, sockets, plugs: new Map(all.map(p => [p.hash, p])), prism, elements: prism ? els : els.slice(0, 1) };
  });
  await loadKw([...subs.flatMap(s => [...s.plugs.keys()]), ...data.exoticArmor.map(e => e.id), ...data.exoticWeapons.map(e => e.id), ...data.artifacts.flatMap(A => A.tiers.flatMap(t => t.perks.map(p => p.hash))), ...data.spirits.map(s => s.hash)]);
  await loadKw(pool.flatMap(g => [g.id, ...g.perks.map(p => p.hash)])); // i perk delle tue copie: dicono quale parla con la build
  if (ctx.stale()) return;
  for (const s of subs) for (const p of s.plugs.values()) p.kws = honest(kw[p.hash], p.description);

  // ---------- la build ----------
  const P = (k) => params.get(k) || '';
  const letters = (v, ok) => [...new Set(v)].filter(k => ok.includes(k)).join('');
  const S = { use: USES[P('u')] ? P('u') : '', needs: '', threats: letters(P('v'), Object.keys(THREATS)), guns: [], sub: subs.find(s => s.id === P('s')) || null, sel: {}, exo: data.exoticArmor.find(e => e.id === P('x')) || null,
    spirits: P('y').split('.').filter(h => data.spirits.some(s => s.hash === h)).slice(0, 2), mods: Object.fromEntries(ARMOR_SLOTS.map(s => [s, []])), relic: null, art: [], targets: Array(6).fill(0), order: /^[0-5]{6}$/.test(P('o')) ? P('o') : '',
    sets: P('b'), armor: [], statMods: /^[0-5](\.[0-5]){0,4}$/.test(P('m')) ? P('m').split('.').map(Number) : [], tuning: P('k'),
    auto: [], goal: Array(6).fill(0), anchor: null, at: '', act: null, brief: null };
  S.needs = S.use ? letters(P('q'), needsFor(S.use)) : '';
  const pieceIds = P('a').split('.').filter(Boolean);
  // Le armi: l'esotica in w, le altre in g con i perk; se tra i pezzi scelti c'è la copia, vale quella.
  const w = data.exoticWeapons.find(e => e.id === P('w'));
  if (w) { const copy = pool.filter(g => g.name === w.name && g.it).sort((a, b) => pieceIds.includes(b.key) - pieceIds.includes(a.key))[0]; S.guns.push(copy || fromCatalog(w)); }
  for (const part of P('g').split(',').filter(x => /^\d+(:[\d.]*)?$/.test(x)).slice(0, 3)) {
    const [h, perks = ''] = part.split(':');
    let g = pool.find(x => pieceIds.includes(x.key) && x.id === h) || pool.find(x => x.id === h && x.it);
    if (!g) { const d = await get(`builder-weapon/${h}`).catch(() => null); if (d) g = catalogGun(d, perks.split('.')); }
    if (g && !S.guns.some(x => x.slot === g.slot)) S.guns.push(perks ? { ...g, chosen: perks } : g);
  }
  function catalogGun(d, perks = []) {
    return { key: `c${d.id}`, id: d.id, name: d.name, icon: d.icon, slot: d.slot, type: d.type_name, sub: d.sub, ammo: d.ammo, element: d.element, frame: d.frame, stops: d.stops, exotic: d.exotic,
      perks: d.columns.flatMap(c => c.plugs).filter(p => perks.includes(p.hash)) };
  }
  if (S.sub) {
    if (P('p')) for (const part of P('p').split(',')) { const [i, hs = ''] = part.split(':'), x = S.sub.sockets.find(k => k.indexes.includes(i)); if (x) S.sel[x.k] = [...(S.sel[x.k] || []), ...hs.split('.').filter(h => x.plugs.some(p => p.hash === h))].slice(0, x.count); }
    else for (const x of S.sub.sockets) if (x.initial) S.sel[x.k] = [x.initial];
    // Posti riempiti dalla guida e mai toccati da te (pa): solo questi si possono cambiare da soli. Senza l'elenco le scelte sono tue.
    const own = P('p') ? P('pa').split('.') : null;
    S.auto = S.sub.sockets.filter(x => !own || own.includes(x.k)).map(x => x.k);
  }
  ARMOR_SLOTS.forEach((s, i) => { S.mods[s] = (P('d').split('-')[i] || '').split('.').map(h => data.mods[s].find(m => m.hashes.includes(h))).filter(Boolean).slice(0, 3); });
  const perksOf = (A) => A.tiers.flatMap(t => t.perks.map(p => ({ ...p, grade: t.grade, kws: trueKws(kw[p.hash], p.description) })));
  S.relic = data.artifacts.find(A => A.id === P('z')) || null;
  if (S.relic) S.art = P('r').split('.').filter(h => perksOf(S.relic).some(p => p.hash === h)).slice(0, 7);
  if (/^\d+(\.\d+){5}$/.test(P('t'))) S.targets = P('t').split('.').map(v => Math.min(200, Number(v)));
  S.goal = /^\d+(\.\d+){5}$/.test(P('tg')) ? P('tg').split('.').map(v => Math.min(200, Number(v))) : [...S.targets];
  S.armor = armor.filter(p => pieceIds.includes(p.instanceId)).map(p => p.instanceId);
  // Il pezzo da cui è partita la build (j=tipo:id) e l'attività per cui è pensata (at=hash della difficoltà).
  const anchorOf = (j) => {
    const [kind, id, hash] = j.split(':');
    if (kind === 'x') { const e = data.exoticArmor.find(x => x.id === id); return e && { kind, id, name: e.name, icon: e.icon }; }
    if (kind === 'w') { const g = S.guns.find(x => x.id === id) || pool.find(x => x.id === id); return g && { kind, id, name: g.name, icon: g.icon, slot: g.slot, exotic: g.exotic }; }
    if (kind === 's') { const s = subs.find(x => x.id === id); return s && { kind, id, name: s.name, icon: s.icon }; }
    if (kind === 'p') { const s = subs.find(x => x.id === id), p = s?.plugs.get(hash); return p && { kind, id, hash, name: p.name, icon: p.icon }; }
    if (kind === 'k') { const k = effects().find(x => x.id === id); return k && { kind, id, name: k.label }; }
    return null;
  };
  // Gli effetti che una sottoclasse di questa classe sa dare: Scossa, Bruciatura, Invisibilità…
  const effects = () => { const by = new Map(); for (const s of subs) for (const p of s.plugs.values()) for (const k of p.kws) if (k.roles.includes('genera')) by.set(k.id, { id: k.id, label: k.label, n: (by.get(k.id)?.n || 0) + 1 });
    return [...by.values()].filter(k => k.n > 1).sort((a, b) => a.label.localeCompare(b.label)); };
  const loadActivity = async (hash) => { const a = !hash ? null : await get(`brief/${hash}`).catch(() => null); S.at = a ? hash : ''; S.act = a || null; S.brief = a?.levels.find(l => l.hash === hash) || null; };
  // Le chiavi che la guida non tratta (massimi, bloccati, nome…) passano intatte.
  const rest = [...params].filter(([k]) => ['tm', 'i', 'h', 'f', 'e', 'xo', 'am', 'fq', 'l', 'n'].includes(k));
  await loadKw(S.guns.flatMap(g => [g.id, ...g.perks.map(p => p.hash)]));
  await loadActivity(/^\d+$/.test(P('at')) ? P('at') : '');
  S.anchor = anchorOf(P('j'));
  const texts = {}; // cosa fanno i perk delle armi scelte
  let textN = 0; // cresce a ogni testo nuovo: i giri delle armi si rileggono solo allora
  const loadTexts = async (list) => { const need = [...new Set(list)].filter(h => h && !texts[h]), parts = [];
    for (let i = 0; i < need.length; i += 200) parts.push(get(`perk-info?ids=${need.slice(i, i + 200).join(',')}`).catch(() => ({})));
    for (const r of await Promise.all(parts)) Object.assign(texts, r); if (need.length) textN++; };
  const gunPerks = () => S.guns.flatMap(g => [...g.perks, ...(g.it?.alt || [])].map(p => p.hash));
  await loadTexts([...gunPerks(), ...pool.flatMap(g => g.perks.map(p => p.hash))]); // anche quelli delle altre tue armi: i consigli li leggono
  if (ctx.stale()) return;

  const steps = () => stepsFor(S.anchor?.kind);
  let step = steps().some(s => s.k === P('passo')) ? P('passo') : 'missione';
  let startKind = S.anchor?.kind || ''; // il punto di partenza che si sta scegliendo
  let ask = '', picked = false, where = ''; // missione: la domanda riaperta, se il punto di partenza è deciso, e il tipo di attività che si sta scegliendo
  let ideas = null; // le tre strade proposte
  let open = null; // l'elenco aperto: { kind, key }
  let found = null, foundKey = ''; // ultimo risultato delle armature

  const query = () => {
    const q = new URLSearchParams({ c: cls }), put = (k, v) => { if (v) q.set(k, v); };
    put('u', S.use); put('q', S.needs); put('v', S.threats); put('s', S.sub?.id);
    put('p', Object.entries(S.sel).filter(([, hs]) => hs.length).map(([k, hs]) => `${k}:${hs.join('.')}`).join(','));
    put('pa', S.auto.join('.'));
    put('x', S.exo?.id); put('y', S.spirits.join('.'));
    put('w', S.guns.find(g => g.exotic)?.id);
    put('g', S.guns.filter(g => !g.exotic).map(g => [g.id, g.chosen || g.perks.map(p => p.hash).join('.')].filter(Boolean).join(':')).join(','));
    put('d', ARMOR_SLOTS.some(s => S.mods[s].length) ? ARMOR_SLOTS.map(s => S.mods[s].map(m => m.hash).join('.')).join('-') : '');
    put('z', S.relic?.id); put('r', S.art.join('.'));
    put('t', S.targets.some(Boolean) ? S.targets.join('.') : ''); put('o', S.order); put('b', S.sets);
    put('a', [...S.guns.filter(g => g.it).map(g => g.key), ...S.armor].join('.')); put('m', S.statMods.join('.')); put('k', S.tuning);
    put('tg', S.goal.some(Boolean) ? S.goal.join('.') : ''); put('at', S.at);
    put('j', S.anchor && [S.anchor.kind, S.anchor.id, S.anchor.hash].filter(Boolean).join(':'));
    for (const [k, v] of rest) put(k, v);
    return q.toString();
  };
  const address = () => `${ROUTE}?passo=${step}&${query()}`;
  // Un po' ovunque: gruppi da ripulire e danni da reggere, senza chiedere altro.
  const roam = () => { S.use = 'l'; S.needs = 'os'; S.threats = ''; };
  const go = (k) => { if (k !== 'missione' && !S.use) roam(); step = k; open = null; ask = ''; history.pushState(null, '', address()); draw(); window.scrollTo({ top: 0 }); root.querySelector('h1')?.focus({ preventScroll: true }); };

  // ---------- cosa sa la build in questo momento ----------
  const plugsOn = () => S.sub ? Object.values(S.sel).flat().map(h => S.sub.plugs.get(h)).filter(Boolean) : [];
  const capOf = () => plugsOn().reduce((a, p) => a + (p.cap || 0), 0);
  const bonus = () => STAT_NAMES.map((_, i) => plugsOn().reduce((a, p) => a + p.stats[i], 0));
  const energy = () => Object.fromEntries(ARMOR_SLOTS.map(s => [s, S.mods[s].reduce((a, m) => a + m.cost, 0)]));
  const exoKws = (e) => !e ? [] : [...honest(kw[e.id], (e.effect || []).map(x => x.text).join('\n')), ...(e.slot === 'classItem' && e === S.exo ? S.spirits.flatMap(h => honest(kw[h], spiritOf(h).description)) : [])];
  // Le parti che si parlano tra loro. skip: quelle da togliere per giudicarne una.
  const parts = (skip = []) => [
    ...(!skip.includes('sotto') ? plugsOn().map(p => ({ id: p.hash, name: p.name, kws: forSuper(p.kws, kitOf(S.sub, plugsOn())), type: p.type, flows: flowsOf(p.description) })) : []),
    ...(S.exo && !skip.includes('eso') ? [{ id: S.exo.id, name: S.exo.name, kws: forSuper(exoKws(S.exo), kitOf(S.sub, plugsOn())), flows: flowsOf(exoText()) }] : []),
    ...S.guns.map(g => ({ id: g.id, name: g.name, kws: [...(kw[g.id] || []), ...g.perks.flatMap(p => kw[p.hash] || [])], flows: gunFlows(g) })),
    ...(!skip.includes('set') && S.armor.length === 5 ? activeBonuses(wearing()).map(b => ({ id: `set${b.h}:${b.n}`, name: b.name, kws: honest([], b.description), flows: flowsOf(b.description) })) : []),
    ...(!skip.includes('mod') ? [...new Map(ARMOR_SLOTS.flatMap(s => S.mods[s]).map(m => [m.name, { id: m.hash, name: m.name, flows: flowsOf(m.description) }])).values()] : []),
    ...(!skip.includes('manuf') && S.relic ? perksOf(S.relic).filter(p => S.art.includes(p.hash)).map(p => ({ id: p.hash, name: p.name, kws: forSuper(p.kws, kitOf(S.sub, plugsOn())), flows: flowsOf(p.description) })) : []),
  ].filter(p => !skip.includes(p.id));
  const LIVE = ['ristoro', 'cura', 'divoramento', 'protezione-aggiuntiva', 'maglia-intessuta', 'armatura-gelo', 'invisibilita'];
  const aliveIn = (list) => S.guns.some(g => rolesOf(g).includes('live')) || list.some(p => p.kws?.some(k => LIVE.includes(k.id) && k.roles.includes('genera')));
  const elementsOn = () => !S.sub ? [] : S.sub.prism ? [...new Set(plugsOn().map(p => toEl(p.type)).filter(Boolean))] : S.sub.elements;
  const base = (skip) => { const others = parts(skip); return { subId: S.sub?.id, focus: S.anchor?.kind === 'k' ? S.anchor.id : '', use: S.use, needs: S.needs, weapons: S.guns, others, targets: wantedStats(), alive: aliveIn(others), elements: elementsOn(), prism: !!S.sub?.prism, kit: kitOf(S.sub, plugsOn()), brief: S.brief }; };
  // Di che elemento sono corpo a corpo, granata e super: con le sottoclassi prismatiche dipende da quali hai scelto.
  const kitOf = (s, plugs) => ({ ...kitEls(s, plugs), scene: sceneOf([...plugs.map(p => ({ ...p, kws: kw[p.hash] || p.kws })), ...S.guns.map(g => ({ ...g, kws: [...(kw[g.id] || []), ...(g.perks || []).flatMap(p => kw[p.hash] || [])] })), ...sceneMore()], s) });
  // Il resto della build, per le condizioni su altre parole chiave ("raccogliere una sfera di Potere"): mod, manufatto, bonus dei set.
  const sceneMore = () => [...new Set(ARMOR_SLOTS.flatMap(s => S.mods[s]))].map(m => ({ name: m.name, kws: kwsIn(m.description) })).concat(S.relic ? perksOf(S.relic).filter(p => S.art.includes(p.hash)).map(p => ({ name: p.name, kws: p.kws || [] })) : [], S.armor.length === 5 ? activeBonuses(wearing()).map(b => ({ name: b.name, kws: kwsIn(b.description) })) : []);
  const kitEls = (s, plugs) => !s ? {} : Object.fromEntries([['melee', /^corpo a corpo/i], ['grenade', /^granata/i], ['super', /^(super|abilità super)/i]].map(([k, re]) => [k, !s.prism ? s.elements : [...new Set(plugs.filter(p => re.test(p.type || '')).map(p => toEl(p.type)).filter(Boolean))]]));
  const wantedStats = () => S.targets.some(Boolean) ? S.targets : S.use ? goalStats(S.use, S.needs).t : [];
  const abilities = () => { const on = new Set(plugsOn().map(p => p.name)); const out = new Map();
    for (const s of subs) for (const x of s.sockets) if (x.limit !== 'cap') for (const p of x.plugs) { const e = out.get(p.name) || { name: p.name, here: false, on: on.has(p.name) }; if (s === S.sub) Object.assign(e, { here: true, k: x.k, hash: p.hash }); out.set(p.name, e); }
    return [...out.values()]; };
  const spiritOf = (h) => data.spirits.find(s => s.hash === h);
  // Le coppie di Spiriti delle tue copie di un oggetto di classe esotico, senza doppioni.
  const pairsOf = (e) => { const by = new Map(); for (const p of armor) if (p.name === e.name) { const l = (p.perks || []).map(k => k.hash).filter(spiritOf); if (l.length) by.set(l.join('.'), l); } return [...by.values()]; };
  const rateExoPart = (e) => rateExotic(e, { ...base(['eso']), abilities: abilities() });
  // Due Spiriti sono due esotiche in piccolo: si giudicano uno per uno. Senza una scelta vale la copia migliore che possiedi.
  const ratePair = (pair) => { const l = pair.map(h => ({ s: spiritOf(h), r: rateExoPart({ name: spiritOf(h).name, kws: honest(kw[h], spiritOf(h).description), effect: [{ text: spiritOf(h).description }] }) }));
    return { spirits: pair, parts: l, score: l.reduce((a, x) => a + x.r.score * 0.7, 0), why: l.flatMap(x => x.r.why.slice(0, 2).map(([t, y]) => [t, `${x.s.name}: ${y[0].toLowerCase()}${y.slice(1)}`])),
      ask: l.map(x => x.r.ask).find(Boolean) || null, linked: l.some(x => x.r.linked), dead: l.every(x => x.r.dead) }; };
  const rateExo = (e) => {
    if (e.slot !== 'classItem') return rateExoPart({ ...e, kws: honest(kw[e.id], (e.effect || []).map(x => x.text).join('\n')) });
    const pairs = e === S.exo && S.spirits.length ? [S.spirits] : pairsOf(e);
    return pairs.length ? pairs.map(ratePair).sort((a, b) => b.score - a.score)[0] : rateExoPart({ ...e, kws: [], effect: [] });
  };
  const exoText = () => !S.exo ? '' : S.exo.slot === 'classItem' ? S.spirits.map(h => spiritOf(h)?.description || '').join('\n') : (S.exo.effect || []).map(x => x.text).join('\n');
  // La sottoclasse composta tutta dalla guida: ogni posto si può ancora cambiare.
  const freshSub = (s, sel = subFor(s).sel) => { S.sub = s; S.sel = sel; S.auto = s.sockets.map(x => x.k); S.paired = null; trimFrags(); };
  const touch = (k) => { S.auto = S.auto.filter(x => x !== k); S.paired = null; };
  // L'esotica proposta vuole un'abilità che la sottoclasse ha: la si mette, se quel posto non l'hai scelto tu e nessun altro traguardo peggiora.
  const pairAbility = () => {
    S.paired = null;
    const ask = S.exo && S.sub && rateExo(S.exo).ask, x = ask && S.sub.sockets.find(k => k.k === ask.k);
    if (!x || !S.auto.includes(x.k) || (x.count === 1 && S.anchor?.kind === 'p' && x.plugs.some(p => p.hash === S.anchor.hash))) return;
    const rank = { ok: 2, warn: 1, no: 0 }, states = () => new Map(status().goals.map(g => [g.id, rank[g.state]])), was = { ...S.sel }, before = states();
    // Tra gli aspetti resta quello che ti tiene in vita: prima chi ridà salute, poi chi dà solo protezione.
    const heals = (h) => { const l = S.sub.plugs.get(h)?.kws.filter(k => k.roles.includes('genera')).map(k => k.id) || []; return l.some(k => ['divoramento', 'cura', 'ristoro'].includes(k)) ? 2 : l.some(k => LIVE.includes(k)) ? 1 : 0; };
    S.sel = { ...was, [x.k]: [ask.hash, ...(was[x.k] || []).filter(h => h !== ask.hash && heals(h)).sort((a, b) => heals(b) - heals(a))].slice(0, x.count) };
    if (x.count > 1) { const full = subFor(S.sub, S.sel).sel; S.sel = Object.fromEntries(S.sub.sockets.map(s => [s.k, (S.auto.includes(s.k) ? full : was)[s.k] || []])); }
    trimFrags();
    const r = rateExo(S.exo), after = states();
    if (r.ask || r.dead || [...before].some(([id, v]) => after.has(id) && after.get(id) < v)) { S.sel = was; return; }
    S.paired = { exo: S.exo.id, k: x.k, name: ask.name, was, old: (was[x.k] || []).filter(h => !S.sel[x.k].includes(h)).map(h => S.sub.plugs.get(h)?.name).filter(Boolean).join(' e ') };
  };
  const setExo = (e) => { S.exo = e; S.spirits = []; if (e) S.spirits = rateExo(e).spirits || []; dropArmor(); };
  // Prova una modifica, legge il risultato e rimette tutto com'era.
  const withBuild = (patch, fn) => { const old = Object.fromEntries(Object.keys(patch).map(k => [k, S[k]])); Object.assign(S, patch); try { return fn(); } finally { Object.assign(S, old); } };
  const held = () => { const a = S.anchor; return !a || ({ x: () => S.exo?.id === a.id, w: () => S.guns.some(g => g.id === a.id), s: () => S.sub?.id === a.id, p: () => S.sub?.id === a.id && Object.values(S.sel).flat().includes(a.hash), k: () => true })[a.kind](); };
  // Quanto ogni arma parla con sottoclasse, esotica e manufatto già scelti: i suoi perk, il suo elemento, quello che chiede l'esotica.
  const traits = (g) => g.perks.filter(p => !/barrel|magazine|scope|tube|blade|guard|batter|grip|stock|bowstring|arrow|haft|intrinsic/i.test(p.cat || ''));
  const gunFlows = (g) => g.flows && g.flowN === textN ? g.flows : (g.flowN = textN, g.flows = [...new Map([...(g.exotic ? g.effect || [] : []).map(e => e.text), ...traits(g).map(p => texts[p.hash]?.text || '')].flatMap(t => flowsOf(t)).map(f => [`${f.from}>${f.to || f.gift}`, f])).values()]);
  const gunKws = (g) => [...(kw[g.id] || []), ...g.perks.flatMap(p => kw[p.hash] || [])];
  const setFit = (used = new Set()) => {
    const others = parts(S.guns.map(g => g.id)), els = elementsOn(), text = exoText(), focus = S.anchor?.kind === 'k' ? S.anchor.id : '', ctxFlow = { use: S.use, targets: wantedStats() };
    for (const g of new Set([...pool, ...S.guns])) {
      const own = gunKws(g), l = others.length ? linksOf([...new Map(own.map(k => [k.id, k])).values()], others) : { score: 0, why: [] }, why = l.why.filter(([t]) => t === 'si').slice(0, 1);
      let fit = Math.max(-4, Math.min(14, l.score * 0.8));
      if (els.includes(g.element)) { fit += 5; why.push(['si', `Stesso elemento di ${S.sub.name}`]); }
      const fl = rateFlows(gunFlows(g), { ...ctxFlow, others }); // anche senza sottoclasse: un perk che ridà granate conta già in una build di granate
      if (fl.score) { fit += Math.max(-4, Math.min(11, fl.score * 0.9)); why.unshift(...fl.why.filter(([t]) => t === 'si').slice(0, 1)); }
      if (text && suitsText(text, g)) { fit += 16; why.unshift(['si', `È il tipo di arma che chiede ${S.exo.name}`]); }
      if (focus && own.some(k => k.id === focus)) { fit += 10; why.unshift(['si', `Parla di ${S.anchor.name}, l'effetto da cui sei partito`]); }
      if (used.has(g.name)) fit -= 9; // già in un'altra proposta: le tre strade devono essere diverse
      g.fit = fit; g.fitWhy = why;
    }
  };
  // Le armi tra cui le correzioni possono pescare: mai al posto di quella da cui sei partito.
  const freePool = () => S.anchor?.kind === 'w' && held() ? pool.filter(g => g.slot !== S.anchor.slot && !(S.anchor.exotic && g.exotic)) : pool;
  const fixedGun = () => { const a = S.anchor, g = a?.kind === 'w' && (S.guns.find(x => x.id === a.id) || pool.filter(x => x.id === a.id).sort((x, y) => (y.fit || 0) + (y.tier || 0) - (x.fit || 0) - (x.tier || 0))[0]); return g ? { [g.slot]: g } : {}; };
  const build = () => ({ use: S.use, needs: S.needs, threats: S.threats, weapons: S.guns, mods: S.mods, art: S.relic ? perksOf(S.relic).filter(p => S.art.includes(p.hash)) : [], targets: S.targets,
    parts: parts(['manuf']).map(p => ({ ...p, superLoop: p.id === S.exo?.id && /\bsuper\b/i.test(exoText()), produces: (p.kws || []).filter(k => k.roles.includes('genera')).map(k => k.id) })) });
  // Le caratteristiche scelte che in questa build restano spente, con il perché.
  const idleArt = () => { if (!S.relic) return []; const c = base(['manuf']); return perksOf(S.relic).filter(p => S.art.includes(p.hash)).map(p => ({ p, r: rateArt(p, c) })).filter(x => x.r.dead).map(x => `${x.p.name}: ${x.r.why[0][1].replace(/^[^:]*: /, '')}`); };
  const status = () => {
    const sub = S.sub && (() => { const n = (f) => S.sub.sockets.filter(f), got = (l) => l.reduce((a, x) => a + (S.sel[x.k]?.length || 0), 0), one = n(x => x.count === 1), asp = n(x => x.count > 1 && x.limit !== 'cap'), fr = n(x => x.limit === 'cap');
      return { name: S.sub.name, picked: got(one), single: one.length, aspects: got(asp), aspectMax: asp.reduce((a, x) => a + Math.min(x.count, x.plugs.length), 0), frags: got(fr), fragMax: Math.min(capOf(), fr.reduce((a, x) => a + x.count, 0)) }; })();
    const r = S.exo && rateExo(S.exo), picked = S.armor.length === 5;
    const better = picked && ['stat', 'verifica'].includes(step) ? upgrade() : null;
    return goalsOf({ ...build(), cls, sub, brief: S.brief, elements: elementsOn(), idleArt: idleArt(), goal: S.goal, better, anchor: S.anchor && { name: S.anchor.name, held: held() }, exo: S.exo && { name: S.exo.name, dead: r.dead, ask: r.ask, linked: r.linked, why: (r.why.find(([t]) => t === (r.dead ? 'no' : 'si')) || r.why.find(([t]) => t === 'info'))?.[1] || 'Non trovo legami con il resto della build: leggi il suo effetto e decidi se ti serve.', owned: ownedNames.has(S.exo.name) }, energy: energy(), relic: S.relic?.name || '',
      set: { chosen: picked, final: picked ? finalStats() : [] }, statMods: S.statMods.length, profile: !!profile });
  };
  // Statistiche del set scelto: base (con la calibrazione) + frammenti + mod da +10.
  const finalStats = () => {
    const b = bonus(), tun = S.tuning ? S.tuning.split('.') : [], v = [...b];
    ARMOR_SLOTS.forEach((s, n) => { const p = armor.find(x => S.armor.includes(x.instanceId) && x.slot === s); if (!p) return;
      const t = data.tuning[tun[n]]; let now = p.base;
      if (t && p.tuning) { const low = new Set(p.tuning.plain.map((x, i) => [x, i]).sort((a, c) => a[0] - c[0] || a[1] - c[1]).slice(0, 3).map(x => x[1])); now = p.tuning.plain.map((x, i) => x + (t.low ? (low.has(i) ? 1 : 0) : t.d[i])); }
      now.forEach((x, i) => { v[i] += x; }); });
    S.statMods.forEach(i => { v[i] += 10; });
    return v.map(x => Math.max(0, x));
  };

  // ---------- azioni ----------
  // Ogni cambio passa di qui: indirizzo, traguardi e schermata restano allineati.
  const changed = async () => { await Promise.all([loadKw(S.guns.flatMap(g => [g.id, ...g.perks.map(p => p.hash)])), loadTexts(gunPerks())]); if (ctx.stale()) return;
    if (profile && S.armor.length === 5) rememberBuild({ name: `${BUILD_CLASSES[cls]} · ${S.sub?.name || S.exo?.name || 'la tua build'}`, q: query() }); history.replaceState(null, '', address()); draw(); };
  const dropArmor = () => { S.armor = []; S.statMods = []; S.tuning = ''; };
  const setGun = (g) => { S.guns = [...S.guns.filter(o => o.slot !== g.slot && !(g.exotic && o.exotic)), g].sort((a, b) => SLOTS.indexOf(a.slot) - SLOTS.indexOf(b.slot)); };
  const trimFrags = () => { let cap = capOf(); for (const x of S.sub.sockets.filter(x => x.limit === 'cap')) { S.sel[x.k] = (S.sel[x.k] || []).slice(0, Math.min(cap, x.count)); cap -= S.sel[x.k].length; } };
  // Le mod di base della missione, più per ogni pezzo quella che alimenta un giro di questa build: si legge dal loro testo.
  const modFlow = (m, others) => rateFlows(flowsOf(m.description).filter(f => !['finisher', 'champion'].includes(f.from)), { others, use: S.use, targets: wantedStats() });
  const wantMods = () => {
    const out = suggestMods({ use: S.use, needs: S.needs, threats: S.threats, weapons: S.guns, cls, element: superEl() });
    if (S.use === 'd') return out;
    const others = parts(['mod']), b = build();
    for (const s of ['helmet', 'arms', 'legs', 'classItem']) {
      const best = data.mods[s].filter(m => !out[s].includes(m.name) && !modTrouble(s, m.name, b)).map(m => ({ m, r: modFlow(m, others) })).sort((a, c) => c.r.score - a.r.score || a.m.cost - c.m.cost)[0];
      if (!best || best.r.score < 7) continue;
      out[s] = [out[s][0], best.m.name, ...out[s].slice(1)]; others.push({ name: best.m.name, flows: flowsOf(best.m.description) });
    }
    return out;
  };
  // L'elemento a cui rispondono le mod armoniche: quello della super.
  const superEl = () => S.sub ? kitOf(S.sub, plugsOn()).super?.[0] || '' : '';
  // Le armature si scelgono prima: le mod da +10 su cui contano le statistiche del set hanno il posto riservato.
  const limitOf = (s) => { const en = energy(), full = ARMOR_SLOTS.filter(o => o !== s && ENERGY - en[o] < STAT_MOD).length; return full < 5 - S.statMods.length ? ENERGY : ENERGY - STAT_MOD; };
  const fillMods = (slots) => { const want = wantMods(); for (const s of slots) S.mods[s] = [];
    for (const s of slots) { const max = limitOf(s); for (const n of want[s]) { const m = data.mods[s].find(m => m.name === n), e = S.mods[s].reduce((a, x) => a + x.cost, 0); if (m && S.mods[s].length < 3 && e + m.cost <= max) S.mods[s].push(m); } } };
  // Quello da cui sei partito e l'abilità che l'esotica nomina entrano per primi: il resto si costruisce attorno.
  const subFor = (s, keep = {}) => {
    const c = base(['sotto']), text = exoText(), first = { ...keep }; Object.assign(c, { subId: s.id, elements: s.elements, prism: s.prism, kit: s.prism ? {} : kitOf(s, []) });
    const put = (x, h) => { first[x.k] = x.count === 1 ? [h] : [h, ...(first[x.k] || []).filter(o => o !== h)]; };
    if (text) for (const x of s.sockets.filter(x => x.limit !== 'cap')) { const p = x.plugs.find(p => (first[x.k] || []).includes(p.hash) && namesAbility(text, p.name)) || x.plugs.find(p => namesAbility(text, p.name)); if (p) put(x, p.hash); }
    if (S.anchor?.kind === 'p' && S.anchor.id === s.id) { const x = s.sockets.find(x => x.plugs.some(p => p.hash === S.anchor.hash)); if (x) put(x, S.anchor.hash); }
    return proposeSub(s.sockets, c, first);
  };
  // Una sottoclasse vale per quanto risponde alla missione e per quanto parla con le armi scelte.
  const rateSub = (s) => {
    const p = subFor(s), why = [], same = S.guns.filter(g => g.element !== 'cinetica' && s.elements.includes(g.element));
    let score = p.score;
    let lost = false; // qui il pezzo da cui sei partito non farebbe niente
    if (S.exo) { const r = withBuild({ sub: s, sel: p.sel }, () => rateExo(S.exo)), si = r.why.find(([t, x]) => t === 'si' && !/il cuore di questa build/.test(x)); // quello che vale per tutte non aiuta a scegliere
      if (r.dead) { lost = S.anchor?.kind === 'x'; score -= 40; why.push(['no', `${S.exo.name} qui non si attiva`]); } else if (si) { score += 12; why.push(['si', S.exo.slot === 'classItem' ? si[1] : `${S.exo.name}: ${si[1][0].toLowerCase()}${si[1].slice(1)}`]); } }
    if (S.anchor?.kind === 'k') { const n = Object.values(p.sel).flat().filter(h => s.plugs.get(h).kws.some(k => k.id === S.anchor.id)).length; score += 6 * n; lost ||= !n; why.push(n ? ['si', `${n === 1 ? 'Un pezzo dà o usa' : `${n} pezzi danno o usano`} ${S.anchor.name}`] : ['no', `Niente qui parla di ${S.anchor.name}`]); }
    if (same.length) { score += 8 * same.length * (s.prism ? 0.6 : 1); why.push(['si', `Stesso elemento di ${same.map(g => g.name).join(' e ')}`]); } else if (S.guns.length) why.push(['info', 'Nessuna delle tue armi è di questo elemento']);
    if (S.needs.includes('s') && !aliveIn(parts(['sotto']))) { const who = Object.values(p.sel).flat().map(h => s.plugs.get(h)).filter(x => x.kws.some(k => LIVE.includes(k.id) && k.roles.includes('genera')));
      if (who.length) why.push(['si', `Ti tiene in vita con ${who.slice(0, 2).map(x => x.name).join(' e ')}`]); else { score -= 14; why.push(['no', 'Non trovo niente che ti curi o ti protegga']); } }
    return { score, why, lost };
  };
  const statKey = () => JSON.stringify([S.targets, S.order, S.exo?.id, S.spirits, energy(), S.sets, bonus()]);
  const search = () => ctx.optimizeArmor(armor, searchOpts(S.targets));
  // Con le armature di oggi si va più vicino al traguardo iniziale del set scelto?
  let ups = null, upsKey = '';
  const upgrade = () => { const k = JSON.stringify([statKey(), S.goal, S.armor]); if (upsKey !== k) { const same = !S.goal.some(Boolean) || S.goal.every((g, i) => g === S.targets[i]); ups = betterSet(armor, searchOpts(same ? S.targets : S.goal), S.armor, same ? findSets().results[0] : null); upsKey = k; } return ups; };
  const searchOpts = (targets) => {
    const exoOwned = S.exo && armor.some(p => p.name === S.exo.name);
    return { targets, bonus: bonus(), exoticName: exoOwned ? S.exo.name : null, noExotic: false, used: energy(), tuning: data.tuning, order: S.order ? [...S.order].map(Number) : null,
      sets: Object.fromEntries(S.sets.split(',').filter(Boolean).map(x => x.split(':')).map(([h, n]) => [h, Number(n)])), spirits: S.spirits };
  };
  const useSet = (r) => { S.armor = r.pieces.map(p => p.instanceId); S.statMods = r.modList; S.tuning = r.tuning.some(Boolean) ? r.tuning.map(h => h || 0).join('.') : ''; };

  // Le sottoclassi dalla più adatta: in fondo quelle dove il pezzo di partenza non farebbe niente.
  const rankedSubs = () => subs.map(s => ({ s, r: rateSub(s) })).sort((a, b) => !!a.r.lost - !!b.r.lost || b.r.score - a.r.score);
  // La proposta di ogni passo: una mossa sola che porta al traguardo, poi si cambia quello che non convince.
  const PROPOSE = {
    armi: () => {
      setFit();
      const fixed = fixedGun(), t = profile ? bestTrio(pool, S, fixed) : null;
      if (!profile && Object.values(fixed)[0]?.exotic) { setGun(Object.values(fixed)[0]); return; }
      if (t) { S.guns = t.weapons; return; }
      // Senza accesso ci sono solo le esotiche, e se ne porta una: si propone quella che copre di più insieme alle armi già scelte.
      const best = pool.map(g => ({ g, v: trioScore([...S.guns.filter(o => o.slot !== g.slot && !(g.exotic && o.exotic)), g], S) })).sort((a, b) => b.v - a.v)[0];
      if (best) setGun(best.g);
    },
    sotto: () => { const own = ['s', 'p'].includes(S.anchor?.kind) && subs.find(x => x.id === S.anchor.id), s = own || rankedSubs()[0].s; freshSub(s); },
    eso: () => { const e = S.anchor?.kind === 'x' ? data.exoticArmor.find(x => x.id === S.anchor.id) : exoList()[0]?.e; if (e) { setExo(e); pairAbility(); } },
    mod: () => fillMods(ARMOR_SLOTS),
    manuf: () => { const best = relicList()[0]; if (best) { S.relic = best.A; S.art = best.f.perks.map(p => p.hash); } },
    stat: () => { const g = goalStats(S.use, S.needs); S.targets = g.t; S.goal = [...g.t]; S.order = g.order; dropArmor(); },
  };
  const exoList = () => data.exoticArmor.filter(e => !profile || ownedNames.has(e.name)).map(e => ({ e, r: rateExo(e) })).sort((a, b) => b.r.score - a.r.score || a.e.name.localeCompare(b.e.name));
  const relicList = () => data.artifacts.map(A => ({ A, f: fillArt({ tiers: A.tiers.map(t => ({ ...t, perks: t.perks.map(p => ({ ...p, kws: trueKws(kw[p.hash], p.description) })) })) }, base(['manuf'])) })).sort((a, b) => b.f.score - a.f.score);

  // Mette nella build il pezzo da cui si parte; quello che c'era già resta finché non lo si ripropone.
  const applyAnchor = (a) => {
    S.anchor = a; ideas = null;
    if (!a) return;
    if (a.kind === 'x') setExo(data.exoticArmor.find(e => e.id === a.id));
    if (a.kind === 'w') { setFit(); const g = Object.values(fixedGun())[0] || extra.get(`c${a.id}`); if (g) setGun(g); }
    if (a.kind === 's' || a.kind === 'p') { const s = subs.find(x => x.id === a.id); if (s !== S.sub) freshSub(s); else if (a.kind === 'p') { S.sel = subFor(s, S.sel).sel; trimFrags(); } }
  };
  // Tre strade diverse per la stessa missione: cambia la sottoclasse, o l'esotica se la sottoclasse è il punto di partenza.
  const findIdeas = () => {
    const a = S.anchor, own = ['s', 'p'].includes(a?.kind) && subs.find(s => s.id === a.id), gun = a?.kind === 'w' ? Object.values(fixedGun())[0] || S.guns.find(g => g.id === a.id) : null;
    const used = new Set(), usedExo = new Set(), out = [], start = { guns: gun ? [gun] : [], relic: null, art: [], sub: null, sel: {}, exo: a?.kind === 'x' ? S.exo : null, spirits: a?.kind === 'x' ? S.spirits : [] };
    const ranked = withBuild(start, () => {
      if (own) return [own, own, own];
      // Fuori le sottoclassi dove il punto di partenza non farebbe niente; se ne restano meno di tre, si ripete la migliore con un'altra esotica.
      const l = subs.map(s => ({ s, r: rateSub(s) })).filter(({ r }) => !r.lost).sort((x, y) => y.r.score - x.r.score).slice(0, 3).map(x => x.s);
      if (!l.length) return subs.slice(0, 1);
      return [...l, l[0], l[0]].slice(0, 3);
    });
    for (const s of ranked) {
      const idea = withBuild({ ...start }, () => {
        S.sub = s; S.sel = subFor(s).sel; trimFrags();
        if (!S.exo) { const l = exoList().filter(x => !x.r.dead && !usedExo.has(x.e.name)), e = l.find(x => x.r.linked) || l[0]; if (e) { S.exo = e.e; S.spirits = e.r.spirits || []; S.sel = subFor(s).sel; trimFrags(); } }
        setFit(used);
        const t = profile ? bestTrio(pool, S, gun ? { [gun.slot]: gun } : {}) : null;
        if (t) S.guns = t.weapons;
        S.sel = subFor(s).sel; trimFrags(); // i frammenti si rifanno sapendo le armi
        const r = S.exo && rateExo(S.exo), goals = status().goals, asked = goals.filter(g => /^(need|champ|shield)/.test(g.id) && ['armi', 'sotto'].includes(g.step));
        return { sub: s, sel: S.sel, exo: S.exo, spirits: S.spirits, guns: S.guns, ok: asked.filter(g => g.state === 'ok').length, all: asked.length, miss: asked.filter(g => g.state !== 'ok').map(g => g.label),
          why: [...(r && !r.linked ? [[a?.kind === 'x' ? 'info' : 'no', a?.kind === 'x' ? `${S.exo.name} non chiede niente di questa sottoclasse: rende per conto suo` : `${S.exo.name}: non trovo legami con il resto, è un ripiego`]] : []), ...(r?.why.filter(([t]) => t === 'si').slice(0, 2).map(([t, x]) => [t, S.exo.slot === 'classItem' ? x : `${S.exo.name}: ${x[0].toLowerCase()}${x.slice(1)}`]) || []), ...S.guns.flatMap(g => (g.fitWhy || []).slice(0, 1).map(([t, x]) => [t, `${g.name}: ${x[0].toLowerCase()}${x.slice(1)}`])).slice(0, 1)] };
      });
      idea.guns.forEach(g => g !== gun && used.add(g.name)); if (idea.exo) usedExo.add(idea.exo.name);
      out.push(idea);
    }
    setFit();
    return out;
  };
  // Le build di giocatori esperti più vicine a questa: cosa avete in comune e cosa cambia, con il video dove lo spiegano.
  const expertsBox = () => {
    if (!S.sub) return '';
    const mine = plugsOn().map(p => p.hash), l = closest({ sub: S.sub.id, exo: S.exo?.id, relic: S.relic?.id, plugs: mine, use: S.use });
    if (!l.length) return '';
    const names = (hs) => hs.map(h => S.sub.plugs.get(h)?.name).filter(Boolean), exoName = (id) => data.exoticArmor.find(e => e.id === id)?.name;
    const deep = (h) => S.sub.sockets.some(x => (x.count > 1 || x.limit === 'cap') && x.plugs.some(p => p.hash === h)); // aspetti e frammenti: le abilità sono gusto
    return `<section class="gd-experts"><h2>Come la fanno gli esperti</h2><p class="gd-note">Build pubblicate con ${esc(S.sub.name)}. Non sono da copiare: guarda dove scelgono diverso da te e chiediti perché.</p>
      ${l.map(({ e }) => { const theirs = e.plugs.filter(deep), same = names(theirs.filter(h => mine.includes(h))), diff = names(theirs.filter(h => !mine.includes(h))), exo = exoName(e.exo);
        return `<article><h3><a href="${e.url}" target="_blank" rel="noopener">${esc(e.title)}</a></h3><p>di ${esc(e.by)} · <a href="https://dim.gg/${e.dim}" target="_blank" rel="noopener">apri in DIM</a></p>
          <ul class="gd-why">${exo ? `<li class="${e.exo === S.exo?.id ? 'si' : 'info'}">${e.exo === S.exo?.id ? 'Stessa esotica' : 'Esotica'}: ${esc(exo)}</li>` : ''}${same.length ? `<li class="si">In comune: ${esc(same.join(', '))}</li>` : ''}${diff.length ? `<li class="info">In più sceglie: ${esc(diff.join(', '))}</li>` : ''}</ul></article>`; }).join('')}</section>`;
  };
  const useIdea = (i) => { Object.assign(S, { sub: i.sub, sel: i.sel, auto: i.sub.sockets.map(x => x.k), paired: null, exo: i.exo, spirits: i.spirits, guns: i.guns }); dropArmor(); };

  // La correzione pronta per un traguardo mancato: { text, run } oppure null.
  const fixFor = (g) => {
    if (g.state === 'ok') return null;
    if (g.need && g.step === 'armi') { const f = weaponFix(g.need, S.guns, freePool(), S); return f ? { text: f.out ? `Metti ${f.in.name} al posto di ${f.out.name}` : `Aggiungi ${f.in.name}`, run: () => setGun(f.in) } : null; }
    if (g.id === 'slots' && S.guns.length) { const t = bestTrio(freePool(), S, Object.fromEntries(S.guns.map(x => [x.slot, x]))); const add = t?.weapons.filter(x => !S.guns.includes(x)) || []; return add.length ? { text: `Completa con ${add.map(x => x.name).join(' e ')}`, run: () => { S.guns = t.weapons; } } : null; }
    if (g.id === 'double') { const dup = S.guns.filter(x => rolesOf(x).includes('hits') && x.id !== (S.anchor?.kind === 'w' && S.anchor.id)).sort((a, b) => a.exotic - b.exotic)[0]; const keep = Object.fromEntries(S.guns.filter(x => x !== dup).map(x => [x.slot, x]));
      const t = dup && bestTrio(freePool().filter(x => !rolesOf(x).includes('hits')), S, keep), neu = t?.weapons.find(x => !S.guns.includes(x)); return neu ? { text: `Prova ${neu.name} al posto di ${dup.name}`, run: () => { S.guns = t.weapons; } } : null; }
    if (['single', 'full'].includes(g.id)) return { text: 'Completa i posti vuoti', run: () => { S.sel = subFor(S.sub, S.sel).sel; trimFrags(); } };
    if (g.id === 'need-s') return saveFix();
    if (g.id === 'exo-works' && g.ask) return { text: `Scegli ${g.ask.name} nella sottoclasse`, run: () => { const x = S.sub.sockets.find(k => k.k === g.ask.k); touch(x.k); S.sel[x.k] = x.count === 1 ? [g.ask.hash] : [...(S.sel[x.k] || []).slice(-(x.count - 1)), g.ask.hash]; trimFrags(); } };
    if (g.id === 'anchor') return { text: `Rimetti ${S.anchor.name}`, run: () => applyAnchor(S.anchor) };
    if (['exo', 'exo-works', 'exo-own'].includes(g.id)) { if (S.anchor?.kind === 'x' && S.exo) return null; const b = exoList().find(x => !x.r.dead); return b && b.e !== S.exo ? { text: `Usa ${b.e.name}`, run: () => setExo(b.e) } : null; }
    if (g.id === 'chest') return { text: 'Metti le resistenze giuste', run: () => fillMods(['chest']) };
    if (g.id === 'surge') return { text: 'Metti i tre Picchi', run: () => fillMods(['legs']) };
    if (['need-m', 'need-c'].includes(g.id)) return { text: 'Rifai l\'elmo', run: () => fillMods(['helmet']) };
    if (g.id === 'waste') { const bad = ARMOR_SLOTS.filter(s => S.mods[s].some((m, i) => g.text.includes(m.name))); return bad.length ? { text: `Rifai ${bad.map(s => PIECES[s].toLowerCase()).join(' e ')}`, run: () => fillMods(bad) } : null; }
    if (['seven', 'idle'].includes(g.id)) return { text: 'Rifai la scelta per questa build', run: () => { S.art = relicList().find(x => x.A === S.relic).f.perks.map(p => p.hash); } };
    if (g.id === 'targets') return { text: 'Usa gli obiettivi di questa missione', run: PROPOSE.stat };
    if (g.id === 'set' && S.targets.some(Boolean)) return { text: 'Prendi il set migliore', run: () => { const r = search().results[0]; if (r) useSet(r); } };
    if (g.id === 'reach' && g.better) return { text: 'Cambia i pezzi e avvicinati', run: () => useSet(upgrade().set) };
    if (g.id === 'reach' && S.targets.every((t, i) => t <= Math.max(0, finalStats()[i]))) return null; // già abbassati: resta l'avviso
    if (g.id === 'reach') return { text: 'Porta gli obiettivi a quello che hai', run: () => { const v = finalStats(); S.targets = S.targets.map((t, i) => t ? Math.min(t, Math.max(0, v[i])) : 0); } };
    return null;
  };
  // Restare in vita: l'aspetto o il frammento migliore che lo fa, al posto di quello che rende meno; se non c'è, un'arma.
  const saveFix = () => {
    if (S.sub) {
      const c = base([]), can = S.sub.sockets.filter(x => x.count > 1).flatMap(x => x.plugs.filter(p => !(S.sel[x.k] || []).includes(p.hash) && p.kws.some(k => LIVE.includes(k.id) && k.roles.includes('genera'))).map(p => ({ x, p, s: ratePiece(p, c).score }))).sort((a, b) => b.s - a.s)[0];
      if (can) {
        const on = S.sel[can.x.k] || [], full = on.length >= (can.x.limit === 'cap' ? Math.min(can.x.count, capOf()) : can.x.count);
        const out = full ? [...on].map(h => S.sub.plugs.get(h)).sort((a, b) => ratePiece(a, base([a.hash])).score - ratePiece(b, base([b.hash])).score)[0] : null;
        return { text: out ? `Metti ${can.p.name} al posto di ${out.name}` : `Aggiungi ${can.p.name}`, run: () => { touch(can.x.k); S.sel[can.x.k] = [...on.filter(h => h !== out?.hash), can.p.hash]; trimFrags(); } };
      }
    }
    const f = weaponFix('s', S.guns, freePool(), S);
    return f ? { text: f.out ? `Metti ${f.in.name} al posto di ${f.out.name}` : `Aggiungi ${f.in.name}`, run: () => setGun(f.in) } : null;
  };

  // ---------- pezzi della pagina ----------
  const pic = (src, c = '') => src ? `<img class="${c}" src="${esc(img(src))}" alt="" loading="lazy">` : `<span class="${c} gd-none"></span>`;
  const whys = (l, n = 3) => l.length ? `<ul class="gd-why">${[...l].sort((a, b) => ORDER[a[0]] - ORDER[b[0]]).slice(0, n).map(([t, x]) => `<li class="${t}">${esc(x)}</li>`).join('')}</ul>` : '';
  const ORDER = { si: 0, no: 1, info: 2 };
  const MARK = { ok: '✓', no: '', warn: '!' }, SAY = { ok: 'Raggiunto', no: 'Manca', warn: 'Da valutare' };
  let fixes = [];
  const goalRow = (g, withFix = true) => { const f = withFix ? fixFor(g) : null; if (f) fixes.push(f);
    return `<li class="${g.state}"><i aria-hidden="true">${MARK[g.state]}</i><span><b>${esc(g.label)}</b><span class="gd-sr">: ${SAY[g.state]}</span>${g.text ? `<small>${esc(g.text)}</small>` : ''}${f ? `<button type="button" class="gd-fix" data-fix="${fixes.length - 1}">${esc(f.text)}</button>` : ''}</span></li>`; };
  const chips = (list, on, attr) => `<div class="gd-chips">${list.map(([k, l]) => `<button type="button" class="${on.includes(k) ? 'on' : ''}" ${attr}="${k}" aria-pressed="${on.includes(k)}">${esc(l)}</button>`).join('')}</div>`;
  // Cosa fare in questo passo, in una frase e con un pulsante solo in evidenza. A passo finito il pulsante forte diventa "Avanti".
  const filled = (k) => ({ armi: S.guns.length === 3 || (!profile && S.guns.length > 0), sotto: !!S.sub, eso: !!S.exo, mod: ARMOR_SLOTS.some(s => S.mods[s].length), manuf: !!S.relic, stat: S.armor.length === 5 || (!profile && S.targets.some(Boolean)) })[k];
  const DO = { armi: 'Premi il pulsante: scelgo le armi tra le tue e ti dico perché. Oppure tocca «Scegli» su un posto e fai da te.', sotto: 'Premi il pulsante: metto super, abilità, aspetti e frammenti. Oppure tocca una sottoclasse qui sotto.',
    eso: 'Premi il pulsante, oppure tocca un\'armatura della lista.', mod: 'Premi il pulsante: riempio i cinque pezzi. Poi cambi solo quello che non ti convince.', manuf: 'Premi il pulsante, oppure tocca un manufatto della lista.', stat: 'Premi il pulsante: fisso quanto serve di ogni statistica, poi cerco le armature.' };
  const proposeBtn = (text, note = '') => { const done = filled(step), nx = steps()[steps().findIndex(s => s.k === step) + 1];
    return `<div class="gd-do ${done ? 'done' : ''}"><p>${done ? '<b>Questo passo è fatto.</b> Puoi andare avanti, o cambiare un pezzo qui sotto.' : `<b>Cosa fare qui.</b> ${DO[step]}`}</p><div>${done && nx ? `<button type="button" class="bx-cta" data-step="${nx.k}">Avanti: ${nx.t} →</button>` : ''}${text ? `<button type="button" class="${done ? 'bx-ghost' : 'bx-cta'}" data-propose>${esc(text)}</button>` : ''}</div>${note ? `<small>${note}</small>` : ''}</div>`; };

  const HEAD = {
    missione: ['Che build vuoi fare?', 'Parti da dove vuoi: un\'attività, un pezzo che ti piace o quello che ti serve. Il resto si costruisce attorno.'],
    armi: ['Quali armi rispondono alla missione?', 'Ogni arma ha un lavoro. Tre armi, tre lavori diversi: così non resta scoperto niente.'],
    sotto: ['Chi ti tiene in piedi mentre spari?', 'La sottoclasse copre quello che le armi non fanno. Un pezzo entra solo se in gioco lo noteresti.'],
    eso: ['Quale esotica rende di più quello che hai già?', 'Una sola. Deve potenziare qualcosa che la build fa davvero, altrimenti è un posto perso.'],
    mod: ['Che mod metti su ogni pezzo?', 'Un compito per pezzo. Se una mod non serve a quel compito, lascia il posto a un\'altra.'],
    manuf: ['Quale manufatto parla delle tue armi?', 'Sette posti. Quello giusto è quello con più caratteristiche che questa build usa davvero.'],
    stat: ['Quali armature indossi?', 'Contano due cose: le statistiche che questa build usa e il bonus che si accende con 2 o 4 pezzi dello stesso set.'],
    verifica: ['La build risponde alla missione?', 'Tutti i traguardi in un posto solo. Quello che manca si sistema da qui.'],
  };

  const VIEW = {
    missione: () => missionView(),

    armi: () => `${proposeBtn(!profile ? 'Proponi l\'arma esotica più adatta' : S.guns.length === 3 ? 'Riproponi le tre armi migliori' : S.guns.length ? `Scegli tu ${S.guns.length === 2 ? 'l\'altra' : 'le altre due'}` : 'Proponi le tre armi migliori', profile ? `Scelte tra le ${ownedGuns.length} che possiedi.` : 'Le altre due cercale per nome. Con l\'accesso le propongo tra le tue.')}
      ${SLOTS.map(slot => { const g = S.guns.find(x => x.slot === slot), others = S.guns.filter(x => x.slot !== slot), r = g && rateWeapon(g, others, S), on = open?.kind === 'gun' && open.key === slot;
        return `<section class="gd-pick ${g ? '' : 'empty'} ${g?.exotic ? 'ex' : ''}" data-slot="${slot}"><div class="gd-now">${pic(g?.icon, 'gd-ic')}<div><small>${SLOT_NAME[slot]}${g ? ` · ${esc(g.type || '')}${g.element ? ` · ${g.element}` : ''}` : ''}</small><b>${esc(g?.name || 'Da scegliere')}${g?.it ? ctx.gradeBadge(g.it.grade, esc) : ''}${tierTag(g?.tier, g?.power)}</b>
          ${r?.roles.length ? `<span class="gd-roles">${r.roles.map(x => `<em>${esc(x)}</em>`).join('')}</span>` : ''}${r ? whys(r.why, 3) : ''}${g ? perksView(g) : ''}</div><button type="button" class="bx-ghost" data-open="gun:${slot}" aria-expanded="${on}">${on ? 'Chiudi' : g ? 'Cambia' : 'Scegli'}</button></div>
          ${on ? gunList(slot, others) : ''}</section>`; }).join('')}`,

    sotto: () => { const ranked = rankedSubs(), top = ranked[0];
      return `${proposeBtn(S.sub ? 'Riproponi sottoclasse, aspetti e frammenti' : 'Proponi sottoclasse, aspetti e frammenti', `In base a ${S.guns.length ? 'armi e missione' : 'missione: con le armi scelte sarebbe più precisa'}.`)}
      <div class="gd-subs">${ranked.map(({ s, r }) => `<button type="button" class="${s === S.sub ? 'on' : ''}" data-sub="${s.id}" aria-pressed="${s === S.sub}">${pic(s.icon)}<span><b>${esc(s.name)}</b>${s === top.s ? '<em class="gd-top">Più adatta</em>' : ''}${whys(r.why, 2)}</span></button>`).join('')}</div>
      ${S.sub ? S.sub.sockets.map(x => socketView(x)).join('') : ''}`; },

    eso: () => { const list = exoList(), cur = S.exo && { e: S.exo, r: rateExo(S.exo) }, others = list.filter(x => x.e !== S.exo), good = others.filter(x => !x.r.dead), dead = others.filter(x => x.r.dead), more = open?.kind === 'exo';
      return `${S.anchor?.kind === 'x' && S.exo ? proposeBtn('', 'È il pezzo da cui parti: qui vedi che cosa chiede, i passi dopo glielo danno.') : list.length ? proposeBtn(S.exo ? 'Riproponi la più adatta' : 'Proponi la più adatta', profile ? `Tra le ${list.length} che possiedi.` : `Tra tutte le ${list.length} della tua classe.`) : '<p class="gd-note">Non possiedi armature esotiche di questa classe.</p>'}
      ${cur ? `<section class="gd-pick ex"><div class="gd-now">${pic(cur.e.icon, 'gd-ic')}<div><small>Scelta · ${PIECES[cur.e.slot]}</small><b>${esc(cur.e.name)}</b>${cur.e.slot === 'classItem' && S.spirits.length ? '' : effect(cur.e)}${whys(cur.r.why, 4)}</div><button type="button" class="bx-ghost" data-exo="">Togli</button></div>${cur.e.slot === 'classItem' ? spiritView() : ''}${S.paired?.exo === cur.e.id ? `<p class="gd-note">Nella sottoclasse ho messo <b>${esc(S.paired.name)}</b>${S.paired.old ? ` al posto di ${esc(S.paired.old)}` : ''}: è quello che questa esotica potenzia.</p><button type="button" class="bx-ghost" data-unpair>Rimetti ${S.paired.old ? esc(S.paired.old) : 'com\'era'}</button>` : ''}</section>` : ''}
      ${good.length ? `<h2 class="gd-h">Che si attivano in questa build</h2><div class="gd-list">${varied(good).slice(0, more ? 99 : 5).map(exoRow).join('')}</div>${good.length > 5 && !more ? `<button type="button" class="gd-more" data-open="exo:1">Mostra le altre ${good.length - 5}</button>` : ''}` : ''}
      ${dead.length ? `<details class="gd-dead"><summary>${dead.length} qui sarebbero sprecate</summary><div class="gd-list">${dead.map(exoRow).join('')}</div></details>` : ''}`; },

    mod: () => { const en = energy(), any = ARMOR_SLOTS.some(s => S.mods[s].length);
      return `${proposeBtn(any ? 'Rifai tutte le mod per questa build' : 'Metti le mod per questa build', S.guns.length ? 'Sono dell\'elemento delle tue armi. Lasciano 3 punti per una mod da +10 dove si può.' : 'Scegli prima le armi: molte mod valgono per un elemento solo.')}
      ${ARMOR_SLOTS.map(s => { const on = open?.kind === 'mod' && open.key === s, left = ENERGY - en[s];
        return `<section class="gd-pick gd-mod" data-slot="${s}"><div class="gd-modh"><div><small>${PIECES[s]}</small><b>${esc(pieceGoal(s, S.use, S.needs))}</b></div>
          <div class="gd-en" title="${en[s]} punti di energia usati su ${ENERGY}"><span>${Array.from({ length: ENERGY }, (_, i) => `<i class="${i < en[s] ? 'on' : i >= ENERGY - STAT_MOD ? 'res' : ''}"></i>`).join('')}</span><small>${left >= STAT_MOD ? 'Resta posto per una mod da +10' : 'Niente posto per una mod da +10'}</small></div>
          <button type="button" class="bx-ghost" data-open="mod:${s}" aria-expanded="${on}">${on ? 'Chiudi' : 'Cambia'}</button></div>
          <div class="gd-mods">${[0, 1, 2].map(i => { const m = S.mods[s][i]; return m ? `<div>${pic(m.icon)}<span><b>${esc(m.name)}</b><small>${esc(m.description.split('\n')[0])}</small>${S.mods[s].indexOf(m) === i ? modWhy(m) : ''}</span>${on ? `<button type="button" class="gd-del" data-mod-del="${s}:${i}" aria-label="Togli ${esc(m.name)}">×</button>` : ''}</div>` : '<div class="empty"><span><small>Posto libero</small></span></div>'; }).join('')}</div>
          ${on ? modList(s, left) : ''}</section>`; }).join('')}`; },

    manuf: () => { const ranked = relicList(), worn = profile?.characters.find(c => c.classType === cls)?.artifactId, c = base(['manuf']);
      return `${proposeBtn(S.relic ? 'Riproponi manufatto e caratteristiche' : 'Proponi manufatto e caratteristiche', 'Si attiva solo in gioco: qui lo pianifichi.')}
      <div class="gd-list">${ranked.map(({ A, f }, n) => `<button type="button" class="gd-row ${A === S.relic ? 'on' : ''}" data-relic="${A.id}" aria-pressed="${A === S.relic}">${pic(A.icon)}<span><b>${esc(A.name)}</b>${n === 0 ? '<em class="gd-top">Più adatto</em>' : ''}${worn === A.id ? '<em>addosso</em>' : ''}<small>${f.best.length ? `Qui rende con ${esc(f.best.join(', '))}` : 'Nessuna caratteristica utile a questa build'}${artHint(A.id, S.use) ? ` · consigliato per ${esc(artHint(A.id, S.use))}` : ''}</small></span></button>`).join('')}</div>
      ${S.relic ? [...S.relic.tiers].reverse().map(t => `<h2 class="gd-h">Grado ${t.grade}</h2><div class="gd-plugs">${t.perks.map(p => { const on = S.art.includes(p.hash), grades = [...S.art, p.hash].map(h => perksOf(S.relic).find(x => x.hash === h).grade), full = !on && !(grades.length <= 7 && grades.filter(g => g >= 2).length <= 5 && grades.filter(g => g >= 3).length <= 2), r = rateArt({ ...p, kws: kw[p.hash] || [] }, c);
        return `<button type="button" class="${on ? 'on' : ''} ${r.score < -8 ? 'dead' : ''}" data-art="${p.hash}" aria-pressed="${on}" ${full ? 'disabled title="Posti finiti per questo grado: togline una"' : ''}>${pic(p.icon)}<span><b>${esc(p.name)}</b><small>${esc(p.description)}</small>${whys(r.why, 2)}</span></button>`; }).join('')}</div>`).join('') : ''}`; },

    stat: () => { const g = goalStats(S.use, S.needs), order = S.order ? [...S.order].map(Number) : [0, 1, 2, 3, 4, 5];
      if (!S.targets.some(Boolean)) return proposeBtn('Imposta gli obiettivi di questa missione', esc(g.t.map((v, i) => v ? `${STAT_NAMES[i]} ${v}` : '').filter(Boolean).join(' · ')));
      const shown = armor.filter(p => S.armor.includes(p.instanceId)).sort((a, b) => ARMOR_SLOTS.indexOf(a.slot) - ARMOR_SLOTS.indexOf(b.slot)), fin = S.armor.length === 5 ? finalStats() : null, best = !profile ? null : kits(), v = fin || best?.results?.[0]?.final;
      const kit = fin ? shown : best?.results?.[0]?.pieces;
      const nx = steps()[steps().findIndex(s => s.k === 'stat') + 1], box = `<div class="gd-do ${fin ? 'done' : ''}"><p>${fin ? '<b>Questo passo è fatto.</b> Ora le mod da mettere su questi pezzi.' : profile ? '<b>Cosa fare qui.</b> Scegli uno dei set qui sotto: il primo è quello che ti consiglio, contando statistiche e bonus dei pezzi.' : '<b>Obiettivi fissati.</b> Per cercare tra le tue armature serve l\'accesso, ma puoi andare avanti.'}</p>${fin || !profile ? `<div><button type="button" class="bx-cta" data-step="${nx.k}">Avanti: ${nx.t} →</button></div>` : ''}</div>`;
      return `${box}${upgradeView()}${profile ? setsView(best) : ''}<section class="gd-stats"><div class="gd-sth"><span>In ordine di importanza</span><span>${fin ? 'Set scelto' : v ? 'Miglior set' : ''}</span><span>Obiettivo</span></div>
        ${order.map((i, n) => `<div class="gd-st ${S.targets[i] ? '' : 'off'} ${v && S.targets[i] && v[i] < S.targets[i] ? 'low' : ''}"><button type="button" data-up="${n}" ${n ? '' : 'disabled'} aria-label="${STAT_NAMES[i]}: più importante">↑</button><b>${STAT_NAMES[i]}</b>
          <i class="gd-bar">${v ? `<u style="width:${Math.min(100, Math.max(0, v[i]) / 2)}%"></u>` : ''}${S.targets[i] ? `<s style="left:${S.targets[i] / 2}%"></s>` : ''}</i><span class="gd-got">${v ? v[i] : '–'}</span>
          <span class="gd-num"><button type="button" data-t="${i}:-10" aria-label="${STAT_NAMES[i]} meno 10">−</button><output>${S.targets[i] || '–'}</output><button type="button" data-t="${i}:10" aria-label="${STAT_NAMES[i]} più 10">+</button></span></div>`).join('')}
        <p class="gd-note">La somma dei tuoi obiettivi è ${S.targets.reduce((a, x) => a + x, 0)}. ${v ? `I tuoi pezzi ne danno ${v.reduce((a, x) => a + x, 0)} in tutto, contando frammenti e mod da +10: quello che non basta si perde dal fondo della lista.` : ''}</p>${goalNote()}</section>
      ${!profile ? '<p class="gd-note">Per cercare tra le tue armature <a href="#/me">accedi con Bungie</a>. Puoi comunque finire la build e salvarla.</p>' : bonusView() + (kit ? roomView(kit, v) : '')}`; },

    verifica: () => { const { goals, review } = status(), open = goals.filter(g => g.state !== 'ok'), no = open.filter(g => g.state === 'no'), warn = open.filter(g => g.state === 'warn');
      const tips = review.checks.filter(c => c.level === 'tip' && c.area === 'mod' || c.area === 'stat');
      return `<section class="gd-verdict ${no.length ? 'no' : warn.length ? 'warn' : 'ok'}"><b>${no.length ? (no.length === 1 ? 'Manca un traguardo' : `Mancano ${no.length} traguardi`) : 'La build è completa'}</b><p>${no.length ? 'Sistemali qui sotto, oppure apri il Builder così com\'è.' : `Copre tutto quello che hai chiesto${warn.length ? `, con ${warn.length === 1 ? 'un punto' : `${warn.length} punti`} su cui ragionare` : ''}. Ora provala: dopo una sconfitta cambia un pezzo solo, quello che è mancato.`}</p></section>
        ${[['Da sistemare', no], ['Da valutare', warn]].filter(([, l]) => l.length).map(([t, l]) => `<h2 class="gd-h">${t}</h2><ul class="gd-goals">${l.map(g => goalRow(g).replace('</span></li>', `<button type="button" class="gd-goto" data-step="${g.step}">Vai a ${steps().find(s => s.k === g.step).t}</button></span></li>`)).join('')}</ul>`).join('')}
        ${tips.length ? `<h2 class="gd-h">Consigli</h2><ul class="gd-tips">${tips.map(c => `<li>${esc(c.text)}</li>`).join('')}</ul>` : ''}
        <h2 class="gd-h">La build</h2>${recap()}
        <div class="gd-end"><a class="bx-cta" href="#/b?${esc(query())}">Apri la build nel Builder</a>${['i', 'd'].includes(S.use) ? `<button type="button" class="bx-ghost" data-pair>${S.use === 'i' ? 'Crea anche la versione per il boss' : 'Crea anche la versione per l\'incontro'}</button>` : ''}</div>
        ${expertsBox()}
        <p class="gd-note">Nel Builder la salvi, la condividi e la equipaggi. Ruoli, soglie e consigli vengono da <a href="${SOURCE.url}" target="_blank" rel="noopener">${SOURCE.title}</a> di ${SOURCE.author}: l'opinione di un giocatore esperto, non dati ufficiali.</p>`; },
  };

  const effect = (e) => (e.effect || []).map(x => `<p class="gd-eff">${esc(x.text.split('\n')[0])}</p>`).slice(0, 1).join('');
  const exoRow = ({ e, r }) => `<button type="button" class="gd-row" data-exo="${e.id}">${pic(e.icon)}<span><b>${esc(e.name)}</b><em>${PIECES[e.slot]}</em>${r.spirits ? `<small>La tua copia migliore: ${esc(r.spirits.map(h => spiritOf(h).name).join(' e '))}</small>` : ''}${effect(e)}${whys(r.why, 3)}</span></button>`;
  const gunRow = (g, r) => `<button type="button" class="gd-row ${g.exotic ? 'ex' : ''}" data-gun="${g.key}">${pic(g.icon)}<span><b>${esc(g.name)}${g.it ? ctx.gradeBadge(g.it.grade, esc) : ''}${tierTag(g.tier, g.power)}</b><em>${esc(g.type || '')}${g.element ? ` · ${g.element}` : ''}</em>${r.roles.length ? `<span class="gd-roles">${r.roles.map(x => `<em>${esc(x)}</em>`).join('')}</span>` : ''}${g.it && traits(g).length ? `<small>${esc(traits(g).map(p => p.name).join(' · '))}</small>` : ''}${whys(r.why, 3)}</span></button>`;
  const gunList = (slot, others) => { const seen = new Set(), cur = S.guns.find(x => x.slot === slot);
    const list = pool.filter(g => g.slot === slot && g.name !== cur?.name).map(g => ({ g, r: rateWeapon(g, others, S) })).sort((a, b) => b.r.score - a.r.score).filter(({ g }) => !seen.has(g.name) && seen.add(g.name));
    const twins = cur ? pool.filter(g => g.it && g.name === cur.name && g.key !== cur.key).map(g => ({ g, r: rateWeapon(g, others, S) })).sort((a, b) => b.r.score - a.r.score) : [];
    return `<div class="gd-open">${twins.length ? `<h2 class="gd-h">Altre tue copie di ${esc(cur.name)}</h2><div class="gd-list">${twins.map(({ g, r }) => gunRow(g, r)).join('')}</div><h2 class="gd-h">Altre armi</h2>` : ''}<input type="search" data-q="${slot}" placeholder="Cerca per nome, anche un'arma che non hai" aria-label="Cerca un'arma"><div class="gd-list" data-found hidden></div><div class="gd-list" data-ranked>${varied(list.slice(0, 8)).map(({ g, r }) => gunRow(g, r)).join('') || '<p class="gd-note">Non ne possiedi: cercala per nome.</p>'}</div></div>`; };
  const socketTitle = (x) => x.limit === 'cap' ? 'Frammenti' : x.count > 1 ? 'Aspetti' : /super/i.test(x.plugs[0]?.type) ? 'Super' : (x.plugs[0]?.type || '').split(' | ')[0].replace(/ (ad arco|solare|da vuoto|da stasi|da telascura).*$/i, '');
  const socketView = (x) => {
    const max = x.limit === 'cap' ? Math.min(x.count, capOf()) : x.count, sel = S.sel[x.k] || [], on = open?.kind === 'sock' && open.key === x.k;
    if (x.plugs.length < 2) return '';
    const rate = (p) => ratePiece(p, base([p.hash])), row = (p, r) => { const is = sel.includes(p.hash), full = !is && max !== 1 && sel.length >= max; return `<button type="button" class="${is ? 'on' : ''} ${r.score < -5 ? 'dead' : ''}" data-plug="${x.k}:${p.hash}" aria-pressed="${is}" ${full ? 'disabled title="Posti finiti: togline uno"' : ''}>${pic(p.icon)}<span><b>${esc(p.name)}</b>${p.cap ? `<em>${p.cap} posti per frammenti</em>` : ''}<small>${esc(p.description)}</small>${whys(r.why, 3)}</span></button>`; };
    const list = varied(x.plugs.map(p => ({ p, r: rate(p) }))).sort((a, b) => sel.includes(b.p.hash) - sel.includes(a.p.hash) || b.r.score - a.r.score);
    return `<section class="gd-pick"><div class="gd-sockh"><b>${esc(socketTitle(x))}</b><small>${max > 1 || x.limit === 'cap' ? `${sel.length} di ${max}${x.limit === 'cap' && !max ? ': li danno gli aspetti' : ''}` : ''}</small><button type="button" class="bx-ghost" data-open="sock:${x.k}" aria-expanded="${on}">${on ? 'Chiudi' : sel.length ? 'Cambia' : 'Scegli'}</button></div>
      <div class="gd-plugs">${list.filter(({ p }) => on || sel.includes(p.hash)).map(({ p, r }) => row(p, r)).join('')}</div></section>`; };
  // Ogni copia di un oggetto di classe esotico ha due Spiriti suoi: sono quelli a decidere se vale il posto.
  const spiritView = () => { const list = pairsOf(S.exo).map(ratePair).sort((a, b) => b.score - a.score);
    if (!list.length) return '<p class="gd-note">I due Spiriti cambiano da copia a copia. Con l\'accesso leggo quelli delle tue.</p>';
    return `<div class="gd-open"><h2 class="gd-h">${list.length === 1 ? 'La tua copia' : 'Le tue copie, dalla più adatta'}</h2><div class="gd-pairs">${list.map((c, n) => { const v = c.spirits.join('.'), on = S.spirits.join('.') === v;
      return `<button type="button" class="${on ? 'on' : ''}" data-spirits="${v}" aria-pressed="${on}">${n || list.length === 1 ? '' : '<em class="gd-top">Più adatta</em>'}${c.parts.map(({ s, r }) => `<span>${pic(s.icon)}<span><b>${esc(s.name)}</b><small>${esc(s.description)}</small>${whys(r.why, 2)}</span></span>`).join('')}</button>`; }).join('')}</div></div>`; };
  const tierTag = (n, power = 0) => `${power ? `<em class="gd-power" title="Potere ${power}">◆ ${power}</em>` : ''}${n ? `<em class="gd-tier t${n}" title="Grado ${n} su 5">Grado ${n}</em>` : ''}`;
  // Calibrare davvero (+5 a una statistica, -5 a un'altra) si può solo dove il gioco offre più di quella bilanciata: grado 5.
  const tunes = (p) => (p.tuning?.options || []).some(h => data.tuning[h] && !data.tuning[h].empty && !data.tuning[h].low);
  const powerOf = (list) => Math.floor(list.reduce((a, p) => a + (p.power || 0), 0) / (list.length || 1));
  // Le ragioni uguali su tutta la lista vanno in fondo: davanti resta quello che distingue ogni pezzo.
  const varied = (list) => { const d = distinct(list.map(x => x.r.why)); return list.map((x, i) => ({ ...x, r: { ...x.r, why: d[i] } })); };
  // I perk della copia scelta, con quello che fanno. "Attivabili" sono gli altri che quella copia ha già e si possono mettere.
  const perksView = (g) => { const own = traits(g), alt = traits({ perks: g.it?.alt || [] }).filter(p => !own.some(o => o.hash === p.hash)), eff = g.exotic ? g.effect || [] : [];
    if (!own.length && !eff.length) return '';
    const line = (name, icon, text) => `<li>${icon ? pic(icon) : ''}<span><b>${esc(name)}</b>${text ? `<small>${esc(text)}</small>` : ''}</span></li>`, seen = new Set(eff.map(x => x.name));
    return `<details class="gd-perks"><summary>${esc([...eff.map(x => x.name), ...own.filter(p => !seen.has(p.name)).map(p => p.name)].slice(0, 4).join(' · '))}</summary><ul>${eff.map(x => line(x.name, '', x.text)).join('')}${own.filter(p => !seen.has(p.name)).map(p => line(p.name, p.icon, texts[p.hash]?.text)).join('')}</ul>${alt.length ? `<p class="gd-note">Questa copia può attivare anche: ${esc(alt.map(p => p.name).join(', '))}.</p>` : ''}</details>`; };

  // ---------- da dove si parte ----------
  const STARTS = [['', 'Da quello che serve', 'Scegli il momento e le richieste, i pezzi li propongo io.'], ['x', 'Da un\'armatura esotica', 'Tutto il resto serve a farla rendere.'], ['w', 'Da un\'arma', 'Resta lei, le altre due le stanno attorno.'],
    ['p', 'Da una super o un\'abilità', 'Anche da un aspetto che vuoi provare.'], ['s', 'Da una sottoclasse', 'L\'elemento lo decidi tu.'], ['k', 'Da un effetto', 'Scossa, Bruciatura, Invisibilità…']];
  const suits = (use) => { const a = S.anchor; if (!a || !['x', 'p'].includes(a.kind)) return false;
    const text = a.kind === 'x' ? exoText() : (() => { const p = S.sub?.plugs.get(a.hash); return p ? `${p.type} ${p.name}` : ''; })(), n = (re) => (text.match(re) || []).length, gr = n(/granat/gi), me = n(/corpo a corpo/gi), su = n(/\bsuper\b/gi);
    const top = Math.max(gr, me, su); return !!top && (use === 'g' ? gr === top : use === 'p' ? me === top && gr < top : use === 'd' ? su === top && gr < top && me < top : false); };
  const pickRow = (attr, val, icon, name, note, more, on) => `<button type="button" class="gd-row ${on ? 'on' : ''}" data-${attr}="${val}" data-find="${esc(`${name} ${note}`.toLowerCase())}" aria-pressed="${!!on}">${pic(icon)}<span><b>${esc(name)}</b><em>${esc(note)}</em>${more ? `<small>${esc(more)}</small>` : ''}</span></button>`;
  const finder = (label, rows) => `<input type="search" data-filter placeholder="${label}" aria-label="${label}"><div class="gd-list gd-tall">${rows}</div>`;
  const abilityKinds = () => { const out = [];
    for (const s of subs) for (const x of s.sockets) if (x.limit !== 'cap') for (const p of x.plugs) { const t = `${x.count > 1 ? 'Aspetto' : (p.type || '').split(' | ')[0]}`; if (!/movimento|salto|classe/i.test(t)) out.push({ s, p, t, super: /super/i.test(t) }); }
    return out.sort((a, b) => b.super - a.super || a.t.localeCompare(b.t) || a.p.name.localeCompare(b.p.name)); };
  const startList = () => {
    if (startKind === 'x') { const l = data.exoticArmor.map(e => ({ e, own: ownedNames.has(e.name) })).sort((a, b) => b.own - a.own || a.e.name.localeCompare(b.e.name));
      return finder('Cerca un\'armatura esotica', l.map(({ e, own }) => pickRow('start', `x:${e.id}`, e.icon, e.name, `${PIECES[e.slot]}${profile && !own ? ' · non ce l\'hai' : ''}`, e.slot === 'classItem' ? 'L\'effetto dipende dai due Spiriti della copia.' : (e.effect || [])[0]?.text.split('\n')[0], S.anchor?.id === e.id)).join('')); }
    if (startKind === 'w') { const seen = new Set(), l = [...pool].sort((a, b) => b.exotic - a.exotic || (b.tier || 0) - (a.tier || 0) || a.name.localeCompare(b.name)).filter(g => !seen.has(g.name) && seen.add(g.name));
      return `<input type="search" data-q="*" placeholder="Cerca per nome, anche un'arma che non hai" aria-label="Cerca un'arma"><div class="gd-list gd-tall" data-found hidden></div><div class="gd-list gd-tall" data-ranked>${l.slice(0, 40).map(g => pickRow('start', `w:${g.id}`, g.icon, g.name, [g.type, g.element].filter(Boolean).join(' · '), g.exotic ? (g.effect || [])[0]?.text.split('\n')[0] : traits(g).map(p => p.name).join(' · '), S.anchor?.id === g.id)).join('')}</div>`; }
    if (startKind === 'p') return finder('Cerca una super, un\'abilità o un aspetto', abilityKinds().map(({ s, p, t }) => pickRow('start', `p:${s.id}:${p.hash}`, p.icon, p.name, `${t} · ${s.name}`, p.description.split('\n')[0], S.anchor?.hash === p.hash && S.anchor.id === s.id)).join(''));
    if (startKind === 's') return `<div class="gd-chips">${subs.map(s => `<button type="button" class="${S.anchor?.id === s.id ? 'on' : ''}" data-start="s:${s.id}" aria-pressed="${S.anchor?.id === s.id}">${esc(s.name)}</button>`).join('')}</div>`;
    if (startKind === 'k') return `<div class="gd-chips">${effects().map(k => `<button type="button" class="${S.anchor?.id === k.id ? 'on' : ''}" data-start="k:${k.id}" aria-pressed="${S.anchor?.id === k.id}">${esc(k.label)}</button>`).join('')}</div>`;
    return '';
  };
  const startView = () => `<section class="gd-block"><h2>Da cosa parti</h2><div class="gd-uses gd-starts">${STARTS.map(([k, t, h]) => `<button type="button" class="${startKind === k ? 'on' : ''}" data-kind="${k}" aria-pressed="${startKind === k}"><b>${t}</b><small>${h}</small></button>`).join('')}</div>
    ${S.anchor && S.anchor.kind === startKind && open?.kind !== 'start' ? `<div class="gd-anchor">${S.anchor.icon ? pic(S.anchor.icon) : ''}<span><small>Tutto si costruisce attorno a</small><b>${esc(S.anchor.name)}</b></span><button type="button" class="bx-ghost" data-open="start:1">Cambia</button></div>` : startKind ? `<div class="gd-open">${startList()}</div>` : ''}</section>`;

  // ---------- attività precisa ----------
  const FRAMES = { 1: 'telai adattivi e di precisione', 2: 'telai leggeri e a fuoco rapido', 3: 'telai aggressivi e a impatto elevato' };
  const EL_NAME = { arco: 'arco', solare: 'solare', vuoto: 'vuoto', stasi: 'stasi', telascura: 'telascura' };
  let actList = null, actFail = false;
  const loadActs = async () => { actFail = false; draw(); actList = await get('brief').catch(() => null); if (ctx.stale()) return false; actFail = !actList?.length; if (actFail) actList = null; return true; };
  const activityView = (part = '') => { const on = open?.kind === 'act', b = S.brief;
    const facts = !b ? '' : `${S.act.levels.length > 1 ? `<div class="gd-chips">${S.act.levels.map(l => `<button type="button" class="${l === b ? 'on' : ''}" data-level="${l.hash}" aria-pressed="${l === b}">${esc(l.label)}</button>`).join('')}</div>` : ''}
      <ul class="gd-facts">${b.shields.length ? `<li><b>Scudi:</b> ${b.shields.map(e => EL_NAME[e]).join(', ')}. Si rompono prima con un'arma o un'abilità dello stesso elemento.</li>` : ''}${b.champions.map(c => `<li><b>${CHAMPIONS[c][0].toUpperCase()}${CHAMPIONS[c].slice(1)}:</b> li fermano le armi con ${FRAMES[c]}, e alcune esotiche.</li>`).join('')}
      ${b.rules.filter(r => /combinazioni|bloccato/i.test(r.name)).map(r => `<li><b>${esc(r.name)}:</b> ${esc(r.text)}</li>`).join('')}${!b.shields.length && !b.champions.length ? '<li>Per questa difficoltà Bungie non dichiara né scudi né campioni.</li>' : ''}
      ${(S.act.notes?.lines || []).map(x => `<li>${esc(x)}</li>`).join('')}</ul>
      <p class="gd-note">${S.act.notes ? `Gli incontri li raccontano ${S.act.notes.sources.map(([n, u]) => `<a href="${u}" target="_blank" rel="noopener">${esc(n)}</a>`).join(' e ')}. ` : 'Bungie non pubblica quali boss ci sono. '}Il picco elementale attivo si vede solo in gioco, prima di partire.</p>`;
    if (part === 'facts') return `<section class="gd-block"><h2>${esc(S.act.name)}: cosa ti aspetta</h2>${facts}</section>`;
    return `<section class="gd-block">${part ? '' : `<h2>Dove la usi</h2>${S.act ? `<div class="gd-anchor gd-act" style="--pic:url('${img(S.act.image)}')"><span><small>${S.act.type === 'Segrete' ? 'Segreta' : 'Incursione'}</small><b>${esc(S.act.name)}</b></span><button type="button" class="bx-ghost" data-open="act:1" aria-expanded="${on}">${on ? 'Chiudi' : 'Cambia'}</button><button type="button" class="bx-ghost" data-level="">Togli</button></div>${facts}`
      : `<div class="gd-chips"><button type="button" class="${on ? '' : 'on'}" data-level="" aria-pressed="${!on}">Un po' ovunque</button><button type="button" class="${on ? 'on' : ''}" data-open="act:1" aria-expanded="${on}">In una segreta o incursione precisa</button></div>`}`}
      ${on ? `<div class="gd-open">${actList ? actList.map(g => `<h2 class="gd-h">${g.type}</h2><div class="gd-acts">${g.list.map(a => `<button type="button" data-level="${a.hash}" style="--pic:url('${img(a.image)}')"><b>${esc(a.name)}</b></button>`).join('')}</div>`).join('') : actFail ? '<p class="gd-note">L\'elenco di segrete e incursioni non arriva dal server. Se il sito gira sul tuo computer, chiudilo e riavvialo: probabilmente è partito prima dell\'ultimo aggiornamento.</p><button type="button" class="bx-ghost" data-acts>Riprova</button>' : '<p class="gd-note">Carico le attività…</p>'}</div>` : ''}</section>`; };

  // Cosa c'è già nella build, passo per passo: una riga ciascuno.
  const tale = (k) => { const n = ARMOR_SLOTS.reduce((a, s) => a + S.mods[s].length, 0);
    return { missione: { name: [S.anchor?.name, S.act?.name || (S.use ? USES[S.use].label : '')].filter(Boolean).join(' · '), icon: S.anchor?.icon }, armi: { name: S.guns.map(g => g.name).join(', ') }, sotto: { name: S.sub?.name, icon: S.sub?.icon }, eso: { name: S.exo?.name, icon: S.exo?.icon },
      mod: { name: n ? `${n} mod` : '' }, manuf: { name: S.relic?.name, icon: S.relic?.icon }, stat: { name: S.armor.length === 5 ? 'Set scelto' : S.targets.some(Boolean) ? 'Obiettivi fissati' : '' } }[k] || {}; };
  // ---------- la missione, una domanda alla volta ----------
  // Ogni risposta si riduce a una riga con «Cambia» e lascia il posto alla domanda dopo.
  const missionView = () => {
    const q = [];
    const startDone = S.anchor || picked || S.use, whereKind = S.act ? 'act' : where || (S.use === 'l' ? 'l' : S.use ? 'x' : ''), whereDone = whereKind === 'l' || (whereKind === 'act' ? S.act : whereKind);
    const kind = STARTS.find(([k]) => k === startKind);
    q.push({ k: 'start', t: 'Da cosa parti?', done: startDone, icon: S.anchor?.icon, a: S.anchor ? S.anchor.name : kind[1],
      body: () => startKind ? `<div class="gd-chips">${STARTS.map(([k, t]) => `<button type="button" class="${startKind === k ? 'on' : ''}" data-kind="${k}">${t}</button>`).join('')}</div><h2 class="gd-h">${{ x: 'Quale armatura?', w: 'Quale arma?', p: 'Quale super o abilità?', s: 'Quale sottoclasse?', k: 'Quale effetto?' }[startKind]}</h2><div class="gd-open">${startList()}</div>` : `<div class="gd-uses gd-starts">${STARTS.map(([k, t, h]) => `<button type="button" class="${startKind === k && (k || picked) ? 'on' : ''}" data-kind="${k}" aria-pressed="${startKind === k}"><b>${t}</b><small>${h}</small></button>`).join('')}</div>` });
    const what = S.anchor ? S.anchor.name : 'la build';
    q.push({ k: 'where', t: S.anchor ? `Dove usi ${esc(what)}?` : 'Dove la usi?', done: whereDone, icon: '', a: whereKind === 'l' ? 'Un po\' ovunque' : whereKind === 'act' ? `${S.act?.name || ''}${S.brief && S.act.levels.length > 1 ? `, ${S.brief.label}` : ''}` : 'In contenuti difficili',
      body: () => `<div class="gd-uses gd-where">${[['l', 'Un po\' ovunque', 'Esplorare, pattuglie, attività tranquille. Non ti chiedo altro.'], ['x', 'In contenuti difficili', 'Scegli tu per quale momento.'], ['act', 'In una segreta o incursione precisa', 'Leggo scudi e campioni di quella attività.']].map(([k, t, h]) => `<button type="button" class="${whereKind === k || (k === 'act' && open?.kind === 'act') ? 'on' : ''}" data-where="${k}"><b>${t}</b><small>${h}</small></button>`).join('')}</div>${open?.kind === 'act' ? activityView('list') : ''}` });
    if (whereDone && whereKind !== 'l') q.push({ k: 'use', t: 'In quale momento?', done: S.use && S.use !== 'l', a: USES[S.use]?.label,
      body: () => `<div class="gd-uses">${Object.entries(USES).filter(([k]) => k !== 'l').map(([k, x]) => `<button type="button" class="${S.use === k ? 'on' : ''}" data-use="${k}" aria-pressed="${S.use === k}"><b>${esc(x.label)}${suits(k) ? `<em class="gd-top">Adatto a ${esc(S.anchor.name)}</em>` : ''}</b><small>${esc(x.hint)}</small></button>`).join('')}</div>` });
    const cur = q.find(x => x.k === ask) || q.find(x => !x.done), shown = q.filter((x, i) => x.done || x === cur || q.slice(0, i).every(y => y.done));
    const next = steps()[1];
    return `<div class="gd-cls"><span>Classe</span><div class="gd-chips">${Object.entries(BUILD_CLASSES).map(([k, l]) => `<button type="button" class="${Number(k) === cls ? 'on' : ''}" data-cls="${k}" aria-pressed="${Number(k) === cls}">${l}</button>`).join('')}</div></div>
      ${shown.map(x => x === cur ? `<section class="gd-block gd-q"><h2>${x.t}</h2>${x.body()}</section>` : `<div class="gd-answer">${x.icon ? pic(x.icon) : '<i aria-hidden="true">✓</i>'}<span><small>${x.t}</small><b>${esc(x.a || '')}</b></span><button type="button" class="bx-ghost" data-ask="${x.k}">Cambia</button></div>`).join('')}
      ${cur ? '' : `${S.act ? activityView('facts') : ''}${S.use !== 'l' ? `<details class="gd-extra"><summary>Dimmi di più, se vuoi: cosa ti aspetta e da cosa ti difendi</summary>${chips(needsFor(S.use).map(k => [k, NEEDS[k]]), S.needs, 'data-need')}${S.use !== 'd' ? `<h2 class="gd-h">Da cosa ti difendi</h2>${chips(Object.entries(THREATS).map(([k, x]) => [k, x[0]]), S.threats, 'data-threat')}` : ''}</details>` : ''}
        <div class="gd-do"><p><b>So quello che mi serve.</b> ${S.anchor ? `Tutto il resto lo scelgo attorno a ${esc(S.anchor.name)}.` : 'Ora scegliamo i pezzi, uno alla volta.'}</p><div><button type="button" class="bx-cta" data-step="${next.k}">Avanti: ${next.t} →</button>${ideas ? '' : '<button type="button" class="bx-ghost" data-ideas>Mostrami tre build già pronte</button>'}</div></div>${ideas ? ideasView() : ''}`}`;
  };

  // ---------- tre strade ----------
  const ideasView = () => `<section class="gd-block"><h2>Tre strade diverse</h2>${ideas ? `<div class="gd-ideas">${ideas.map((i, n) => `<article><header>${pic(i.sub.icon)}<b>${esc(i.sub.name)}</b></header>
      <ul class="gd-kit">${i.exo ? `<li class="ex">${pic(i.exo.icon)}<span>${esc(i.exo.name)}</span></li>` : ''}${i.guns.map(g => `<li class="${g.exotic ? 'ex' : ''}">${pic(g.icon)}<span>${esc(g.name)}</span></li>`).join('')}</ul>${whys(i.why, 3)}
      <p class="gd-note">${!i.guns.length ? 'Le armi si scelgono nel loro passo.' : i.all ? `Richieste coperte: ${i.ok} su ${i.all}${i.miss.length ? `. Manca: ${esc(i.miss.join(', ').toLowerCase())}` : ''}.` : ''}</p><button type="button" class="bx-cta" data-idea="${n}">Parti da questa</button></article>`).join('')}</div>`
    : `<p class="gd-note">Stessa missione, pezzi diversi. Ne scegli una e poi cambi quello che vuoi, oppure vai avanti passo per passo.</p><button type="button" class="bx-ghost" data-ideas>Mostrami tre idee</button>`}</section>`;

  // ---------- armature pezzo per pezzo ----------
  const roomView = (pieces, final) => {
    const order = S.order ? [...S.order].map(Number) : [0, 1, 2, 3, 4, 5], goal = S.goal.some(Boolean) ? S.goal : S.targets, next = nextPiece(pieces, final, goal, order);
    return `<h2 class="gd-h">Quanto può dare ogni pezzo</h2><div class="gd-room">${pieces.map(p => { const r = pieceRoom(p), max = r.top || 90; return `<div>${pic(p.icon)}<span><b>${esc(p.name)}</b>${tierTag(p.tierType === 6 ? 0 : r.tier, p.power)}${p.tierType === 6 ? '<em class="gd-tier ex">Esotica</em>' : ''}<small>${PIECES[p.slot]}${p.model ? ` · ${esc(p.model)}: ${archetypeText(p.model)}` : ''}</small></span>
      <i class="gd-bar"><u class="next" style="width:${Math.min(100, r.full / max * 100)}%"></u><u style="width:${Math.min(100, r.now / max * 100)}%"></u></i><span class="gd-rn"><b>${r.now}</b><small>${[r.full > r.now ? `${r.full} al capolavoro` : '', r.top ? `tetto ${r.top}` : '', r.tier || p.tierType === 6 ? '' : 'senza grado'].filter(Boolean).join(' · ')}</small></span></div>`; }).join('')}</div>
      <p class="gd-note">Il tetto è il massimo di quel grado, capolavoro compreso; le armature vecchie un grado non ce l'hanno. Le armature esotiche con un archetipo hanno le statistiche di grado 5, qualunque sia la loro età.</p>
      ${next ? `<div class="gd-seek"><b>Cosa cercare</b><p>${PIECES[next.slot]} di grado 5, archetipo ${next.model} (${archetypeText(next.model)}). Quel pezzo oggi ti dà ${next.now} in ${STAT_NAMES[next.stat]}, il posto dove si guadagna di più.</p></div>` : ''}`; };
  const goalNote = () => { const sum = S.goal.reduce((a, x) => a + x, 0), max = SET_MAX + bonus().reduce((a, x) => a + x, 0), low = S.goal.some((g, i) => g > S.targets[i]);
    return `${sum > max ? `<p class="gd-note">Il traguardo chiede ${sum} punti. Cinque pezzi di grado 5 al capolavoro, con cinque mod da +10 e i tuoi frammenti, ne danno circa ${max}: qualcosa resta indietro comunque, e tocca all'ultima della lista.</p>` : ''}
      ${low ? `<div class="gd-seek"><b>Traguardo iniziale: ${S.goal.map((v, i) => v ? `${STAT_NAMES[i]} ${v}` : '').filter(Boolean).join(', ')}</b><p>L'hai abbassato a quello che hai oggi. Lo tengo da parte: quando un'armatura nuova ti ci avvicina, te lo dico.</p><button type="button" class="bx-ghost" data-regoal>Torna al traguardo iniziale</button></div>` : ''}`; };
  const upgradeView = () => { const u = S.armor.length === 5 && upgrade(); return !u ? '' : `<section class="gd-up"><b>Puoi fare meglio con quello che hai</b><p>${esc(u.gains.map(g => `${STAT_NAMES[g.i]} da ${g.from} a ${g.to}${g.to >= g.target ? ', traguardo raggiunto' : ` su ${g.target}`}`).join('. '))}.${u.losses.length ? ` In cambio scendono ${esc(u.losses.map(g => `${STAT_NAMES[g.i]} da ${g.from} a ${g.to}`).join(', '))}: sono più in basso nella tua lista.` : ''}</p>
      <ul>${u.swaps.map(s => `<li><small>${PIECES[s.slot]}</small>${pic(s.out.icon)}<span>${esc(s.out.name)}</span><i aria-label="diventa">→</i>${pic(s.in.icon)}<span>${esc(s.in.name)}${tierTag(s.in.gearTier, s.in.power)}</span></li>`).join('')}</ul><button type="button" class="bx-ghost" data-upgrade>Cambia questi pezzi</button></section>`; };
  const modList = (s, left) => { const want = wantMods()[s], b = build();
    const others = parts(['mod']), list = data.mods[s].map(m => ({ m, top: want.includes(m.name), bad: modTrouble(s, m.name, b), fl: modFlow(m, others).why.filter(([t]) => t === 'si') })).sort((a, c) => c.top - a.top || !!a.bad - !!c.bad || c.fl.length - a.fl.length || a.m.name.localeCompare(c.m.name));
    return `<div class="gd-open gd-plugs">${list.map(({ m, top, bad, fl }) => { const why = S.mods[s].length >= 3 ? 'Hai già tre mod: togline una' : m.cost > left ? 'Energia insufficiente' : ENERGY - left + m.cost > limitOf(s) ? 'Qui serve posto per la mod da +10 su cui conta il tuo set' : ''; return `<button type="button" class="${bad ? 'dead' : ''}" data-mod="${s}:${m.hash}" ${why ? `disabled title="${why}"` : ''}>${pic(m.icon)}<span><b>${esc(m.name)}</b><em>${m.cost} energia</em>${top ? '<em class="gd-top">Consigliata</em>' : ''}<small>${esc(m.description)}</small>${bad ? whys([['no', bad.replace(`${m.name}: `, '')]]) : whys(fl, 1)}</span></button>`; }).join('')}</div>`; };
  const modWhy = (m) => whys(modFlow(m, parts(['mod'])).why.filter(([t]) => t === 'si'), 1);
  const findSets = () => { const k = statKey(); if (foundKey !== k) { found = search(); foundKey = k; } return found; };
  const setNote = (l) => { const n = l.filter(tunes).length, low = l.filter(p => p.power && p.power < topArmor - 100);
    return `Potere medio ${powerOf(l)}. ${n === 5 ? 'Tutti i pezzi si possono calibrare.' : n ? `${n} su 5 si ${n === 1 ? 'può' : 'possono'} calibrare: serve il grado 5.` : 'Nessun pezzo si può calibrare: serve il grado 5.'}${low.length ? ` Da infondere: ${esc(low.map(p => `${p.name} (${p.power})`).join(', '))}.` : ''}`; };
  const topArmor = Math.max(0, ...armor.map(p => p.power || 0));
  // ---------- bonus dei set: 2 pezzi ne danno uno, 4 un altro ----------
  const wearing = () => armor.filter(p => S.armor.includes(p.instanceId));
  const activeBonuses = (list) => { const n = new Map(); for (const p of list) if (p.set && data.sets[p.set.hash]) n.set(String(p.set.hash), (n.get(String(p.set.hash)) || 0) + 1);
    return [...n].flatMap(([h, k]) => data.sets[h].perks.filter(b => b.n <= k).map(b => ({ h, set: data.sets[h].name, ...b }))); };
  const rateSetBonus = (b, c = base(['set'])) => rateBonus(b, c, (SETS[S.use] || []).find(([h, n]) => h === b.h && n === b.n)?.[2]);
  // Quello che puoi mettere insieme con i tuoi pezzi, dal più utile a questa build. Il posto dell'esotica non conta: non fa parte di nessun set.
  const bonusOptions = () => { const have = new Map(), c = base(['set']), exoSlot = S.exo?.slot;
    for (const p of armor) if (p.set && p.slot !== exoSlot && data.sets[p.set.hash]) have.set(String(p.set.hash), (have.get(String(p.set.hash)) || new Set()).add(p.slot));
    return [...have].flatMap(([h, slots]) => { let sum = 0; return [...data.sets[h].perks].sort((a, b) => a.n - b.n).filter(b => slots.size >= b.n).map(b => { const r = rateSetBonus({ h, ...b }, c); sum += Math.max(0, r.score); return { h, n: b.n, slots, b, r, score: r.score, sum }; }); }).sort((a, b) => b.sum - a.sum); };
  const wantSets = () => Object.fromEntries(S.sets.split(',').filter(Boolean).map(x => x.split(':')).map(([h, n]) => [h, Number(n)]));
  const toText = (o) => Object.entries(o).map(([h, n]) => `${h}:${n}`).join(',');
  let kitList = null, kitKey = '';
  // I set tra cui scegliere: i migliori con i bonus più utili e quello che guarda solo le statistiche. Vince chi ci perde meno di quanto guadagna.
  const kits = () => {
    const k = JSON.stringify([statKey(), S.use, S.needs, S.sel, S.art, S.guns.map(g => g.key)]); if (kitKey === k) return kitList;
    const plain = findSets(), c = base(['set']);
    const dress = (r, sets) => { const bonus = activeBonuses(r.pieces).map(b => ({ ...b, r: rateSetBonus(b, c) })), lack = lackCost(r.final, S.targets); return { ...r, sets, bonus, lack, worth: bonus.reduce((a, b) => a + Math.max(0, Math.min(24, b.r.score)), 0) - lack }; };
    let results = plain.results.slice(0, 3).map(r => dress(r, S.sets));
    if (!S.sets && plain.results.length) {
      const o = bonusOptions().filter(x => x.score > 0), two = o.filter(x => x.n === 2).slice(0, 3), combos = [...o.slice(0, 3).map(x => ({ s: { [x.h]: x.n }, v: x.sum })), ...two.flatMap((a, i) => two.slice(i + 1).map(b => ({ s: { [a.h]: 2, [b.h]: 2 }, v: a.sum + b.sum })))].sort((a, b) => b.v - a.v).slice(0, 3);
      const made = combos.map(({ s }) => { const r = ctx.optimizeArmor(armor, { ...searchOpts(S.targets), sets: s }).results[0]; return r && dress(r, toText(s)); }).filter(Boolean);
      const seen = new Set(), id = (r) => r.pieces.map(p => p.instanceId).join();
      const pure = { ...results[0], sets: '', pure: true };
      results = [...made, pure].sort((a, b) => b.worth - a.worth).concat(results.slice(1).map(r => ({ ...r, sets: '' }))).filter(r => !seen.has(id(r)) && seen.add(id(r)));
      if (!results.slice(0, 3).some(r => id(r) === id(pure))) results = [...results.slice(0, 2), pure];
    }
    kitKey = k; return kitList = { ...plain, results: results.slice(0, 3) };
  };
  const bonusLine = (b) => `<li><b>${b.n} pezzi · ${esc(b.set)}: ${esc(b.name)}</b><small>${esc(b.description.replace(/\n+/g, ' '))}</small>${whys(b.r.why.filter(([t]) => t !== 'info'), 2)}</li>`;
  // Per chi vuole decidere da sé: ogni bonus che i tuoi pezzi possono accendere.
  const bonusView = () => { const l = bonusOptions(), on = wantSets(); if (!l.length) return '';
    return `<details class="gd-dead gd-bon" ${S.sets ? 'open' : ''}><summary>Scegli tu il bonus: ${l.length} che i tuoi pezzi possono accendere</summary><div class="gd-list">${l.map(x => `<button type="button" class="gd-row ${on[x.h] === x.n ? 'on' : ''}" data-bset="${x.h}:${x.n}" aria-pressed="${on[x.h] === x.n}"><span><b>${esc(data.sets[x.h].name)}</b><em>${x.n} pezzi: ${esc(x.b.name)}</em><small>${esc(x.b.description.replace(/\n+/g, ' '))}</small>${whys(x.r.why, 2)}</span></button>`).join('')}</div></details>`; };
  const setsView = (f) => {
    const head = '';
    if (f.missing?.length) return `${head}<p class="gd-note">Ti mancano armature per: ${f.missing.map(s => PIECES[s]).join(', ')}.</p>`;
    if (!f.results.length) return `${head}<p class="gd-note">Con questo bonus del set non esiste nessuna combinazione: toglilo.</p>`;
    return `${head}<h2 class="gd-h">I set migliori tra le tue ${armor.length} armature</h2><div class="gd-sets">${f.results.slice(0, 3).map((r, n) => { const on = S.armor.length === 5 && r.pieces.every(p => S.armor.includes(p.instanceId)); return `<div class="${on ? 'on' : ''}"><div class="gd-seth"><b>${r.pure && n ? 'Solo statistiche' : n ? `Alternativa ${n}` : 'Consigliato'}</b><small>${r.feasible ? 'Arriva a tutti gli obiettivi' : `Mancano ${r.final.map((v, i) => v < S.targets[i] ? `${STAT_NAMES[i]} ${S.targets[i] - v}` : '').filter(Boolean).join(', ')}`}</small></div>
      <div class="gd-pieces">${r.pieces.map(p => `<span class="${p.tierType === 6 ? 'ex' : ''}" title="${esc(`${p.name}${p.power ? `, potere ${p.power}` : ''}${p.gearTier ? `, grado ${p.gearTier}` : ''}`)}">${pic(p.icon)}<small>${p.power || ''}${p.gearTier ? `<i>G${p.gearTier}</i>` : ''}</small></span>`).join('')}</div><p class="gd-note">${setNote(r.pieces)}</p>${r.bonus?.length ? `<ul class="gd-bonus">${r.bonus.map(bonusLine).join('')}</ul>` : '<p class="gd-note">Nessun bonus di set acceso.</p>'}<div class="gd-fin">${r.final.map((v, i) => `<span class="${v < S.targets[i] ? 'low' : ''}"><small>${STAT_NAMES[i]}</small><b>${v}</b></span>`).join('')}</div><button type="button" class="${on || n || S.armor.length === 5 ? 'bx-ghost' : 'bx-cta'}" data-set="${n}" ${on ? 'disabled' : ''}>${on ? 'Scelto' : 'Usa questo set'}</button></div>`; }).join('')}</div>`; };
  const recap = () => `<div class="gd-recap">
    <div><small>Sottoclasse</small><b>${esc(S.sub?.name || '–')}</b><span>${plugsOn().map(p => `<img src="${esc(img(p.icon))}" alt="${esc(p.name)}" title="${esc(p.name)}" loading="lazy">`).join('')}</span></div>
    <div><small>Armi</small>${S.guns.map(g => `<b>${pic(g.icon)}${esc(g.name)}</b>`).join('') || '<b>–</b>'}</div>
    <div><small>Esotica</small><b>${S.exo ? pic(S.exo.icon) + esc(S.exo.name) : '–'}</b></div>
    <div><small>Mod</small>${ARMOR_SLOTS.map(s => `<p><i>${PIECES[s]}</i>${S.mods[s].map(m => esc(m.name)).join(', ') || '–'}</p>`).join('')}</div>
    <div><small>Manufatto</small><b>${esc(S.relic?.name || '–')}</b><span>${S.relic ? perksOf(S.relic).filter(p => S.art.includes(p.hash)).map(p => `<img src="${esc(img(p.icon))}" alt="${esc(p.name)}" title="${esc(p.name)}" loading="lazy">`).join('') : ''}</span></div></div>`;

  // ---------- il banco (#/b-banco): stessa guida, raccontata come una costruzione ----------
  // Niente liste di traguardi: a ogni passo tre scelte prese da quello che hai, con cosa ti danno e a cosa si legano;
  // a destra la build si monta pezzo per pezzo, e ogni pezzo dice perché è lì. I dettagli completi restano a un clic.
  const BHEAD = {
    missione: ['Da dove parte la tua build?', 'Un\'attività, un\'esotica che vuoi far rendere, un\'arma o un modo di giocare. Tutto il resto si costruisce attorno a questo.'],
    armi: ['Con cosa spari?', 'Tre posti, tre lavori. Qui sotto le tue armi che rendono di più in questa build, con il lavoro che fanno.'],
    sotto: ['Da dove viene il tuo potere?', 'La sottoclasse riempie quello che le armi non coprono. Scegli l\'elemento, poi gli aspetti e i frammenti che lo fanno girare.'],
    eso: ['Quale esotica moltiplica quello che hai?', 'Una sola. Tra le tue, quelle che si accendono davvero con i pezzi già sul banco.'],
    mod: ['Cosa fa ogni pezzo di armatura?', 'Ogni pezzo ha un compito. Le mod lo rendono preciso.'],
    manuf: ['Quale manufatto parla con le tue armi?', 'Sette caratteristiche: conta quante questa build ne usa davvero.'],
    stat: ['Fin dove arrivano le tue armature?', 'Prima la statistica che conta di più per questa build, poi il miglior set tra i pezzi che possiedi.'],
    verifica: ['Ecco la tua build', 'Rileggi come si tengono insieme i pezzi. Quello che resta da sistemare si sistema da qui.'],
  };
  const cap1 = (x) => x ? `${x[0].toLowerCase()}${x.slice(1)}` : '';
  const firstWhy = (l = [], t = 'si') => (l.find(([k]) => k === t) || [])[1] || '';
  // Una carta di scelta: cosa è, cosa ti dà (si), cosa costa (no), e il segno se è già sul banco.
  const choice = (attr, val, on, icon, name, kind, why, extra = '', cls = '') => `<button type="button" class="gb-card ${on ? 'on' : ''} ${cls}" data-${attr}="${esc(val)}" aria-pressed="${!!on}">
    <span class="gb-card-ic">${pic(icon)}</span><span class="gb-card-t"><small>${esc(kind)}</small><b>${esc(name)}</b>${extra}</span>
    ${why.length ? `<ul class="gb-gain">${[...why].sort((a, b) => ORDER[a[0]] - ORDER[b[0]]).slice(0, 3).map(([t, x]) => `<li class="${t}">${esc(x)}</li>`).join('')}</ul>` : ''}
    <em class="gb-pick">${on ? 'Sul banco' : 'Metti sul banco'}</em></button>`;
  const topGuns = (slot) => { const others = S.guns.filter(x => x.slot !== slot), cur = S.guns.find(x => x.slot === slot), seen = new Set();
    const l = pool.filter(g => g.slot === slot).map(g => ({ g, r: rateWeapon(g, others, S) })).sort((a, b) => (b.g.key === cur?.key) - (a.g.key === cur?.key) || b.r.score - a.r.score).filter(({ g }) => !seen.has(g.name) && seen.add(g.name));
    return l.slice(0, 3); };
  // L'arte delle esotiche: lo screenshot dell'oggetto, letto una volta e poi tenuto. Le carte la ricevono quando arriva.
  const SHOT = new Map();
  const shotStyle = (id) => SHOT.get(id) ? ` style="--pic:url('${img(SHOT.get(id))}')"` : '';
  const loadShots = () => { const ids = [...root.querySelectorAll('[data-shot]')].map(b => b.dataset.shot).filter(id => !SHOT.has(id));
    for (const id of new Set(ids)) { SHOT.set(id, ''); fetch(`/api/def/DestinyInventoryItemDefinition/${id}`).then(r => r.json()).then(d => { const u = d.def?.screenshot; if (!u) return; SHOT.set(id, u);
      root.querySelectorAll(`[data-shot="${id}"]`).forEach(b => { b.style.setProperty('--pic', `url('${img(u)}')`); b.classList.add('shot'); }); }).catch(() => {}); } };
  // Una carta d'esotica: l'arte dietro, il nome, il suo effetto per intero e cosa porta a questa build.
  const exoCard = (e, r, on, attr = 'exo', val = e.id, note = '') => { const eff = (e.effect || [])[0];
    const text = e.slot === 'classItem' ? 'L\'effetto dipende dai due Spiriti della copia.' : eff ? eff.text.split('\n').filter(Boolean).slice(0, 2).join(' ') : '';
    return `<button type="button" class="gb-exo ${on ? 'on' : ''} ${SHOT.get(e.id) ? 'shot' : ''}" data-${attr}="${esc(val)}" data-shot="${e.id}" data-find="${esc(`${e.name} ${PIECES[e.slot]} ${text}`.toLowerCase())}" aria-pressed="${!!on}"${shotStyle(e.id)}>
      <span class="gb-exo-top">${pic(e.icon)}<span><small>${esc(PIECES[e.slot])}${note ? ` · ${esc(note)}` : ''}</small><b>${esc(e.name)}</b></span></span>
      ${text ? `<span class="gb-exo-eff">${eff && e.slot !== 'classItem' ? `<i>${esc(eff.name)}</i>` : ''}${esc(text)}</span>` : ''}
      ${r?.why?.length ? `<ul class="gb-gain">${[...r.why].sort((a, b) => ORDER[a[0]] - ORDER[b[0]]).slice(0, 2).map(([t, x]) => `<li class="${t}">${esc(x)}</li>`).join('')}</ul>` : ''}
      ${exoTies(e, on && attr === 'exo')}
      <em class="gb-pick">${on ? (attr === 'exo' ? 'Sul banco' : 'Si parte da qui') : (attr === 'exo' ? 'Metti sul banco' : 'Parti da questa')}</em></button>`; };
  const exoStartGrid = () => { const l = data.exoticArmor.map(e => ({ e, own: !profile || ownedNames.has(e.name), r: rateExo(e) })).sort((a, b) => b.own - a.own || b.r.score - a.r.score || a.e.name.localeCompare(b.e.name));
    return `<input type="search" data-filter placeholder="Cerca un'armatura esotica, anche per effetto" aria-label="Cerca un'armatura esotica"><div class="gb-exo-grid">${l.map(({ e, own, r }) => exoCard(e, own ? r : null, S.anchor?.id === e.id, 'start', `x:${e.id}`, own ? '' : 'non ce l\'hai')).join('')}</div>`; };
  // Cosa cambia nei legami se metti questo pezzo: si prova lo scambio su una copia del momento e si confronta.
  const bondMap = () => new Map(bondsOf().live.map(b => [b.id, b.label]));
  const tryWith = (over, fn) => { const keep = {}; for (const k in over) keep[k] = S[k]; Object.assign(S, over); try { return fn(); } finally { Object.assign(S, keep); } };
  const ties = (put, row, on) => { try {
      if (on) { const live = bondsOf().live, mine = (l) => l.some(p => p.row === row), gives = live.filter(b => mine(b.gen)).map(b => b.label), takes = live.filter(b => !mine(b.gen) && mine(b.use)).map(b => b.label);
        if (!gives.length && !takes.length) return `<span class="gb-ties"><em class="idle">Non lega con gli altri pezzi</em></span>`;
        return `<span class="gb-ties">${gives.length ? `<em class="hold">Dà ${esc(gives.slice(0, 3).join(', '))}</em>` : ''}${takes.length ? `<em class="hold">Sfrutta ${esc(takes.slice(0, 3).join(', '))}</em>` : ''}</span>`; }
      const now = bondMap();
      const then = tryWith(put, bondMap), gain = [...then].filter(([id]) => !now.has(id)).map(x => x[1]), lose = [...now].filter(([id]) => !then.has(id)).map(x => x[1]);
      if (!gain.length && !lose.length) return '';
      return `<span class="gb-ties">${gain.length ? `<em class="up">Accende ${esc(gain.slice(0, 3).join(', '))}</em>` : ''}${lose.length ? `<em class="down">Spegne ${esc(lose.slice(0, 3).join(', '))}</em>` : ''}</span>`;
    } catch { return ''; } };
  const gunTies = (g, on) => ties({ guns: [...S.guns.filter(x => x.slot !== g.slot), g] }, `gun${SLOTS.indexOf(g.slot)}`, on);
  const exoTies = (e, on) => ties({ exo: e, spirits: e.slot === 'classItem' ? (rateExo(e).spirits || []) : S.spirits }, 'eso', on);
  const subTies = (x, on) => ties({ sub: x, sel: subFor(x).sel }, 'sotto', on);
  // Una carta di sottoclasse: la sua arte a tutta carta, il colore dell'elemento, gli aspetti e i frammenti che userebbe.
  const EL_HUE = { arco: '#7fd3ff', solare: '#ff9a3c', vuoto: '#b48cff', stasi: '#6f9bff', telascura: '#3fe0a6', prismatico: '#ff7ad9' };
  const subCard = (x, r, on) => { const el = x.prism ? 'prismatico' : x.elements[0] || '', sel = on ? S.sel : subFor(x).sel;
    const plugs = Object.values(sel || {}).flat().map(h => x.plugs.get(h)).filter(p => p && p.icon);
    const style = ` style="--el:${EL_HUE[el] || '#c9a24a'};${x.image ? `--pic:url('${img(x.image)}')` : ''}"`;
    return `<button type="button" class="gb-exo gb-sub ${x.image ? 'shot' : ''} ${on ? 'on' : ''}" data-sub="${x.id}" aria-pressed="${!!on}"${style}>
      <span class="gb-exo-top">${pic(x.icon)}<span><small>${x.prism ? 'Prismatica' : `Elemento ${esc(el)}`}</small><b>${esc(x.name)}</b></span></span>
      ${plugs.length ? `<span class="gb-sub-plugs" title="Aspetti e frammenti per questa build">${plugs.slice(0, 10).map(p => `<span title="${esc(p.name)}">${pic(p.icon)}</span>`).join('')}</span>` : ''}
      ${subTies(x, on)}
      ${r.why.length ? `<ul class="gb-gain">${[...r.why].sort((a, b) => ORDER[a[0]] - ORDER[b[0]]).slice(0, 2).map(([t, w]) => `<li class="${t}">${esc(w)}</li>`).join('')}</ul>` : ''}
      <em class="gb-pick">${on ? 'Sul banco' : 'Metti sul banco'}</em></button>`; };
  // Una carta d'arma: l'arte dell'arma dietro, i ruoli e i perk della copia in primo piano.
  const gunCard = (g, r, on) => { const eff = g.exotic ? (g.effect || [])[0] : null, perks = traits(g).slice(0, 4);
    return `<button type="button" class="gb-exo gb-gun ${g.exotic ? 'ex' : 'plain'} ${on ? 'on' : ''} ${SHOT.get(g.id) ? 'shot' : ''}" data-gun="${esc(g.key)}" data-shot="${g.id}" aria-pressed="${!!on}"${shotStyle(g.id)}>
      ${r.roles.length ? `<span class="gb-gun-roles">${r.roles.map(x => `<em>${esc(x)}</em>`).join('')}</span>` : ''}
      <span class="gb-exo-top">${pic(g.icon)}<span><small>${esc([g.type, g.element].filter(Boolean).join(' · '))}${g.tier ? ` · Grado ${g.tier}` : ''}</small><b>${esc(g.name)}</b></span></span>
      ${eff ? `<span class="gb-exo-eff"><i>${esc(eff.name)}</i>${esc(eff.text.split('\n')[0])}</span>` : ''}
      ${perks.length ? `<span class="gb-gun-perks">${perks.map(p => `<span>${p.icon ? pic(p.icon) : ''}${esc(p.name)}</span>`).join('')}</span>` : ''}
      ${r.why.length ? `<ul class="gb-gain">${[...r.why].sort((a, b) => ORDER[a[0]] - ORDER[b[0]]).slice(0, 2).map(([t, x]) => `<li class="${t}">${esc(x)}</li>`).join('')}</ul>` : ''}
      ${gunTies(g, on)}
      <em class="gb-pick">${on ? 'Sul banco' : 'Metti sul banco'}</em></button>`; };
  // Primo passo del banco: da dove parte la build, a grandi carte. Ogni carta apre sotto di sé la scelta che le serve.
  const START_CARDS = [
    ['Un posto', [['act', 'Un\'attività', 'Una segreta o un\'incursione precisa: campioni e scudi li leggo io.', '⌖']]],
    ['Un pezzo che vuoi usare', [['x', 'Un\'armatura esotica', 'Tutto il resto serve a farla rendere.', '◈'], ['w', 'Un\'arma', 'Resta lei, le altre due le stanno attorno.', '➶'],
      ['s', 'Una sottoclasse', 'L\'elemento lo decidi tu.', '◆'], ['p', 'Una super o un\'abilità', 'Anche un aspetto che vuoi provare.', '✦']]],
    ['Un modo di giocare', [['g', 'Tante granate', 'La build gira attorno alle granate, che tornano di continuo.', '✺'], ['pm', 'Corpo a corpo', 'Colpi potenziati che tornano di continuo.', '✠'],
      ['d', 'Danni al boss', 'Solo la fase danni: arma, super e potenziamenti.', '☄'], ['k', 'Un effetto', 'Scossa, Bruciatura, Invisibilità…', '❋']]],
  ];
  const startCard = ([k, t, h, glyph]) => {
    const kind = ['x', 'w', 's', 'p', 'k'].includes(k), use = { g: 'g', pm: 'p', d: 'd' }[k];
    const attr = k === 'act' ? `data-open="act:1"` : kind ? `data-kind="${k}"` : `data-use="${use}"`;
    const on = k === 'act' ? !!S.act || open?.kind === 'act' : kind ? startKind === k : S.use === use;
    const got = k === 'act' ? S.act?.name : kind && S.anchor?.kind === k ? S.anchor.name : '';
    const icon = k === 'act' ? '' : kind && S.anchor?.kind === k ? S.anchor.icon : '';
    const bg = k === 'act' && S.act?.image ? ` style="--pic:url('${img(S.act.image)}')"` : '';
    return `<button type="button" class="gb-start ${on ? 'on' : ''} ${bg ? 'pic' : ''}" ${attr} aria-pressed="${on}"${bg}>
      <span class="gb-glyph" aria-hidden="true">${icon ? pic(icon) : glyph}</span><b>${t}</b><small>${got ? `Scelto: ${esc(got)}` : h}</small></button>`;
  };
  const missioneBanco = () => {
    const kindOpen = startKind && ['x', 'w', 's', 'p', 'k'].includes(startKind);
    const pickBox = !kindOpen ? '' : S.anchor && S.anchor.kind === startKind && open?.kind !== 'start'
      ? `<div class="gd-anchor">${S.anchor.icon ? pic(S.anchor.icon) : ''}<span><small>Tutto si costruisce attorno a</small><b>${esc(S.anchor.name)}</b></span><button type="button" class="bx-ghost" data-open="start:1">Cambia</button></div>`
      : `<div class="gd-open">${startKind === 'x' ? exoStartGrid() : startList()}</div>`;
    return `<section class="gd-block gb-cls"><div class="gd-chips">${Object.entries(BUILD_CLASSES).map(([k, l]) => `<button type="button" class="${Number(k) === cls ? 'on' : ''}" data-cls="${k}" aria-pressed="${Number(k) === cls}">${l}</button>`).join('')}</div></section>
      ${START_CARDS.map(([g, list]) => `<section class="gb-starts"><h2 class="gb-lab">${g}</h2><div class="gb-start-grid n${list.length}">${list.map(startCard).join('')}</div></section>`).join('')}
      ${pickBox ? `<section class="gd-block gb-follow">${pickBox}</section>` : ''}
      ${S.act || open?.kind === 'act' ? activityView() : ''}
      <section class="gd-block"><h2>Per quale momento</h2><div class="gd-uses">${Object.entries(USES).map(([k, x]) => `<button type="button" class="${S.use === k ? 'on' : ''}" data-use="${k}" aria-pressed="${S.use === k}"><b>${esc(x.label)}${suits(k) ? `<em class="gd-top">Adatto a ${esc(S.anchor.name)}</em>` : ''}</b><small>${esc(x.hint)}</small></button>`).join('')}</div></section>
      ${S.use ? `<section class="gd-block"><h2>Cosa ti aspetta</h2>${chips(needsFor(S.use).map(k => [k, NEEDS[k]]), S.needs, 'data-need')}</section>
      ${S.use !== 'd' ? `<section class="gd-block"><h2>Da cosa ti difendi <small>facoltativo</small></h2>${chips(Object.entries(THREATS).map(([k, x]) => [k, x[0]]), S.threats, 'data-threat')}</section>` : ''}` : ''}${S.use && S.needs ? ideasView() : ''}`;
  };
  const CHOICES = {
    armi: () => SLOTS.map(slot => { const l = topGuns(slot);
      return `<section class="gb-slot"><h2>${SLOT_NAME[slot]}</h2>${l.length ? `<div class="gb-exo-grid">${l.map(({ g, r }) => gunCard(g, r, S.guns.some(x => x.key === g.key))).join('')}</div>` : '<p class="gd-note">Nessuna tua arma per questo posto: cercala qui sotto, in tutte le opzioni.</p>'}</section>`; }).join(''),
    sotto: () => { const l = subs.map(s => ({ s, r: rateSub(s) })).sort((a, b) => (b.s === S.sub) - (a.s === S.sub) || b.r.score - a.r.score).slice(0, 3);
      return `<div class="gb-exo-grid">${l.map(({ s, r }) => subCard(s, r, s === S.sub)).join('')}</div>
        ${S.sub ? `<h2 class="gd-h">Come la fai girare</h2><p class="gd-note">Aspetti e frammenti scelti per questa build. Apri un gruppo per vedere le alternative e il perché di ognuna.</p>${S.sub.sockets.map(x => socketView(x)).join('')}` : ''}`; },
    eso: () => { const l = exoList(), cur = S.exo && l.find(x => x.e === S.exo), good = l.filter(x => !x.r.dead && x.e !== S.exo), top = [...(cur ? [cur] : []), ...good].slice(0, 3);
      if (!top.length) return '<p class="gd-note">Non possiedi armature esotiche di questa classe.</p>';
      return `<div class="gb-exo-grid">${top.map(({ e, r }) => exoCard(e, r, e === S.exo)).join('')}</div>
        ${S.exo?.slot === 'classItem' ? spiritView() : ''}`; },
    manuf: () => { const l = relicList().slice(0, 3);
      return `<div class="gb-cards">${l.map(({ A, f }) => choice('relic', A.id, A === S.relic, A.icon, A.name, 'Manufatto', f.best.length ? [['si', `Rende con ${f.best.slice(0, 3).join(', ')}`]] : [['no', 'Nessuna caratteristica utile a questa build']])).join('')}</div>`; },
  };
  // Il banco: ogni pezzo con il suo perché. Cambia solo quello che si è appena mosso.
  let lastBoard = {}, moreOpen = false;
  const subsAll = () => { const ranked = subs.map(s => ({ s, r: rateSub(s) })).sort((a, b) => b.r.score - a.r.score);
    return `<div class="gd-subs">${ranked.map(({ s, r }) => `<button type="button" class="${s === S.sub ? 'on' : ''}" data-sub="${s.id}" aria-pressed="${s === S.sub}">${pic(s.icon)}<span><b>${esc(s.name)}</b>${whys(r.why, 2)}</span></button>`).join('')}</div>`; };
  const boardRows = () => {
    const rows = [], guns = SLOTS.map(s => S.guns.find(g => g.slot === s));
    const start = S.anchor ? `Parti da ${S.anchor.name}` : S.act ? `${S.act.name}${S.brief ? `, ${S.brief.label}` : ''}` : S.use ? USES[S.use].label : '';
    rows.push({ k: 'missione', label: 'Partenza', icon: S.anchor?.icon || '', name: start || 'Da scegliere', note: S.use && (S.anchor || S.act) ? USES[S.use].label : S.needs ? [...S.needs].map(k => NEEDS[k]).slice(0, 2).join(' · ') : '' });
    rows.push({ k: 'sotto', label: 'Sottoclasse', icon: S.sub?.icon, name: S.sub?.name, note: S.sub ? firstWhy(rateSub(S.sub).why) : '', icons: plugsOn().map(p => p.icon) });
    guns.forEach((g, i) => rows.push({ k: 'armi', id: `gun${i}`, label: SLOT_NAME[SLOTS[i]], icon: g?.icon, name: g?.name, ex: g?.exotic, note: g ? (() => { const r = rateWeapon(g, S.guns.filter(x => x !== g), S); return firstWhy(r.why) || r.roles.join(' · '); })() : '' }));
    rows.push({ k: 'eso', label: 'Esotica', icon: S.exo?.icon, name: S.exo?.name, ex: true, note: S.exo ? firstWhy(rateExo(S.exo).why) || firstWhy(rateExo(S.exo).why, 'info') : '' });
    const nm = ARMOR_SLOTS.reduce((a, s) => a + S.mods[s].length, 0);
    rows.push({ k: 'mod', label: 'Mod', name: nm ? `${nm} mod su 5 pezzi` : '', note: nm ? ARMOR_SLOTS.filter(s => S.mods[s].length).slice(0, 2).map(s => `${PIECES[s]}: ${S.mods[s].map(m => m.name).join(', ')}`).join(' · ') : '' });
    rows.push({ k: 'manuf', label: 'Manufatto', icon: S.relic?.icon, name: S.relic?.name, note: S.relic ? (() => { const f = relicList().find(x => x.A === S.relic)?.f; return f?.best.length ? `Rende con ${f.best.slice(0, 3).join(', ')}` : ''; })() : '' });
    const fin = S.armor.length === 5 ? finalStats() : null;
    rows.push({ k: 'stat', label: 'Armature', name: fin ? 'Set scelto' : S.targets.some(Boolean) ? 'Obiettivi fissati' : '', note: fin && activeBonuses(wearing()).length ? activeBonuses(wearing()).map(b => `${b.set}, ${b.n} pezzi: ${b.name}`).join(' · ') : (fin || S.targets).some(Boolean) ? (fin || S.targets).map((v, i) => v ? `${STAT_NAMES[i]} ${v}` : '').filter(Boolean).slice(0, 4).join(' · ') : '' });
    return rows;
  };
  // I legami tra i pezzi sul banco: chi genera un effetto e chi lo sfrutta. Una riga per effetto, con i pezzi ai due capi.
  let lastBonds = null;
  const bondsOf = () => { const kit = kitOf(S.sub, plugsOn()), pieces = [
      ...plugsOn().map(p => ({ row: 'sotto', name: p.name, icon: p.icon, kws: forSuper(p.kws, kit) })),
      ...(S.exo ? [{ row: 'eso', name: S.exo.name, icon: S.exo.icon, kws: forSuper(exoKws(S.exo), kit) }] : []),
      ...S.guns.map(g => ({ row: `gun${SLOTS.indexOf(g.slot)}`, name: g.name, icon: g.icon, kws: gunKws(g) })),
      ...(S.relic ? perksOf(S.relic).filter(p => S.art.includes(p.hash)).map(p => ({ row: 'manuf', name: p.name, icon: p.icon, kws: forSuper(p.kws || [], kit) })) : [])];
    const by = new Map();
    for (const p of pieces) for (const k of p.kws || []) { if (k.id === 'trascendenza') continue;
      const b = by.get(k.id) || by.set(k.id, { id: k.id, label: k.label, gen: [], use: [] }).get(k.id);
      if (k.roles.includes('genera') && !b.gen.includes(p)) b.gen.push(p);
      if (k.roles.includes('sfrutta') && !b.use.includes(p)) b.use.push(p); }
    const all = [...by.values()];
    const live = all.filter(b => b.gen.length && b.use.some(u => !b.gen.includes(u) || b.gen.length > 1)).sort((a, b) => (b.gen.length + b.use.length) - (a.gen.length + a.use.length));
    const loose = all.filter(b => !b.gen.length && b.use.length && b.id !== 'sfere');
    return { live, loose }; };
  const bondView = () => { const { live, loose } = bondsOf(); if (!live.length && !loose.length) return '';
    const keys = live.map(b => b.id), fresh = (id) => lastBonds && !lastBonds.includes(id);
    const ends = (l) => `<span class="gb-bond-end">${l.slice(0, 4).map(p => `<span title="${esc(p.name)}">${pic(p.icon)}</span>`).join('')}${l.length > 4 ? `<em>+${l.length - 4}</em>` : ''}</span>`;
    const names = (l) => [...new Set(l.map(p => p.name))].slice(0, 2).join(' e ') + (l.length === 3 ? ' e un altro' : l.length > 3 ? ` e altri ${l.length - 2}` : '');
    const rows = (b) => [...new Set([...b.gen, ...b.use].map(p => p.row))].join(' ');
    const html = `<div class="gb-bonds"><b>Come si parlano</b><small>${live.length ? `${live.length} ${live.length === 1 ? 'legame' : 'legami'} tra i pezzi. Passaci sopra per vedere chi c'entra.` : 'Nessun pezzo ne aiuta ancora un altro.'}</small>
      ${live.slice(0, 6).map(b => { const use = b.use.filter(u => !b.gen.includes(u) || b.gen.length > 1);
        return `<div class="gb-bond ${fresh(b.id) ? 'new' : ''}" data-rows="${rows(b)}" tabindex="0">${ends(b.gen)}<span class="gb-bond-k"><i></i><em>${esc(b.label)}</em><i></i></span>${ends(use)}
          <p>${esc(names(b.gen))} ${b.gen.length > 1 ? 'generano' : 'genera'} <b>${esc(b.label)}</b>; ${esc(names(use))} ${use.length > 1 ? 'la sfruttano' : 'la sfrutta'}.</p></div>`; }).join('')}
      ${live.length > 6 ? `<p class="gb-bond-more">e altri ${live.length - 6}</p>` : ''}
      ${loose.slice(0, 2).map(b => `<div class="gb-bond loose" data-rows="${rows(b)}" tabindex="0">${ends(b.use)}<p><b>${esc(b.label)}</b> serve a ${esc(names(b.use))}, ma niente sul banco la genera.</p></div>`).join('')}</div>`;
    lastBonds = keys;
    return html; };
  // L'ultimo passo racconta la build: chi è, come gira attraverso i suoi legami, dove è forte e cosa le manca.
  const storyBanco = () => { const { goals } = status(), { live, loose } = bondsOf();
    // Nel vantaggio solo quello che la build sa fare, non le caselle di montaggio (pezzo scelto, slot pieni…).
    const SETUP = ['use', 'needs', 'threats', 'anchor', 'slots', 'double', 'sub', 'single', 'full', 'exo', 'exo-own', 'relic', 'seven', 'room', 'waste', 'targets'];
    const ok = goals.filter(g => g.state === 'ok' && !SETUP.includes(g.id)), no = goals.filter(g => g.state === 'no'), warn = goals.filter(g => g.state === 'warn');
    const names = (l) => { const u = [...new Set(l.map(p => p.name))]; return u.length > 2 ? `${u.slice(0, -1).join(', ')} e ${u.at(-1)}` : u.join(' e '); };
    const heart = S.anchor?.name || S.exo?.name || S.guns.find(g => g.exotic)?.name || '';
    const who = S.sub ? (S.sub.prism ? `${BUILD_CLASSES[cls]} prismatico` : S.sub.name) : '', art = /^(s[^aeiou]|z|gn|ps)/i.test(who) ? 'Uno' : 'Un';
    const title = who ? `${art} ${who}${heart ? ` costruito attorno a ${heart}` : ''}` : 'La tua build';
    const inBond = (row) => live.some(b => [...b.gen, ...b.use].some(p => p.row === row));
    const idle = [...S.guns.map(g => ({ name: g.name, icon: g.icon, row: `gun${SLOTS.indexOf(g.slot)}`, step: 'armi' })), ...(S.exo ? [{ name: S.exo.name, icon: S.exo.icon, row: 'eso', step: 'eso' }] : [])].filter(p => !inBond(p.row));
    const icons = [S.sub && S.sub.icon, ...SLOTS.map(sl => S.guns.find(g => g.slot === sl)?.icon), S.exo?.icon, S.relic?.icon].filter(Boolean);
    const bits = [S.use && USES[S.use].label, S.act?.name].filter(Boolean).join(' · ');
    const hero = `<section class="gb-story-hero"${S.sub?.image ? ` style="--pic:url('${img(S.sub.image)}')"` : ''}>
      <small>${esc(BUILD_CLASSES[cls])}${bits ? ` · ${esc(bits)}` : ''}</small><h2>${esc(title)}</h2>
      <p>${live.length ? `${live.length} ${live.length === 1 ? 'legame tiene' : 'legami tengono'} insieme i pezzi` : 'I pezzi non si aiutano ancora tra loro'}${ok.length ? `, ${ok.length} ${ok.length === 1 ? 'traguardo coperto' : 'traguardi coperti'}` : ''}${no.length ? `, ${no.length} da sistemare` : ''}.</p>
      <span class="gb-story-kit">${icons.map(i => pic(i)).join('')}</span></section>`;
    const loop = live.length ? `<ol class="gb-loop">${live.map(b => { const use = b.use.filter(u => !b.gen.includes(u) || b.gen.length > 1);
        return `<li><span class="gb-loop-ic">${b.gen.slice(0, 3).map(p => pic(p.icon)).join('')}</span><span class="gb-loop-k">${esc(b.label)}</span><span class="gb-loop-ic">${use.slice(0, 4).map(p => pic(p.icon)).join('')}</span>
          <p><b>${esc(names(b.gen))}</b> ${b.gen.length > 1 ? 'generano' : 'genera'} ${esc(b.label)}; <b>${esc(names(use))}</b> ${use.length > 1 ? 'la sfruttano' : 'la sfrutta'}.</p></li>`; }).join('')}</ol>`
      : '<p class="gd-note">Nessun pezzo ne aiuta un altro. Torna alla Sottoclasse o all\'Esotica e guarda le carte che dicono «Accende».</p>';
    const goto = (k) => `<button type="button" class="gd-goto" data-step="${k}">Vai a ${steps().find(x => x.k === k)?.t || k}</button>`;
    const lacks = [
      ...no.map(g => goalRow(g).replace('</span></li>', `${goto(g.step)}</span></li>`)),
      ...loose.map(b => `<li class="warn"><i aria-hidden="true">${MARK.warn}</i><span><b>${esc(b.label)} senza fonte</b><small>Serve a ${esc(names(b.use))}, ma niente sul banco la genera.</small></span></li>`),
      ...idle.map(p => `<li class="warn"><i aria-hidden="true">${MARK.warn}</i><span><b>${esc(p.name)} lavora da solo</b><small>Non entra in nessun legame: è il primo pezzo da ripensare.</small>${goto(p.step)}</span></li>`),
      ...warn.map(g => goalRow(g).replace('</span></li>', `${goto(g.step)}</span></li>`))];
    return `${hero}
      <section class="gb-story-part"><h2 class="gb-lab">Come gira</h2>${loop}</section>
      ${ok.length ? `<section class="gb-story-part"><h2 class="gb-lab">Il suo vantaggio</h2><ul class="gb-wins">${ok.map(g => `<li><b>${esc(g.label)}</b>${g.text ? `<small>${esc(g.text)}</small>` : ''}</li>`).join('')}</ul></section>` : ''}
      <section class="gb-story-part"><h2 class="gb-lab">Cosa le manca</h2>${lacks.length ? `<ul class="gd-goals">${lacks.join('')}</ul>` : '<p class="gb-done">Niente di importante. Ora provala: dopo una sconfitta cambia un pezzo solo, quello che è mancato.</p>'}</section>
      <div class="gd-end"><a class="bx-cta" href="#/b?${esc(query())}">Apri la build nel Builder</a>${['i', 'd'].includes(S.use) ? `<button type="button" class="bx-ghost" data-pair>${S.use === 'i' ? 'Crea anche la versione per il boss' : 'Crea anche la versione per l\'incontro'}</button>` : ''}</div>
      <details class="gb-more"><summary>Tutti i controlli, uno per uno</summary>${VIEW.verifica()}</details>`; };
  const boardView = (goals) => {
    const rows = boardRows(), now = Object.fromEntries(rows.map(r => [r.id || r.k + r.label, `${r.name}|${r.icons?.join()}`])), filled = rows.filter(r => r.name).length;
    const html = `<aside class="gb-board" aria-label="La tua build"><header><b>La tua build</b><small>${filled} pezzi su ${rows.length} sul banco</small></header>
      ${rows.map(r => { const key = r.id || r.k + r.label, landed = lastBoard[key] !== undefined && lastBoard[key] !== now[key] && r.name;
        return `<button type="button" data-row="${r.id || r.k}" class="gb-row ${r.name ? '' : 'empty'} ${r.ex && r.name ? 'ex' : ''} ${landed ? 'landed' : ''} ${r.k === step ? 'cur' : ''}" data-step="${r.k}">
          <span class="gb-row-ic">${r.name ? pic(r.icon) : '<i></i>'}</span><span class="gb-row-t"><small>${r.label}</small><b>${esc(r.name || 'Da montare')}</b>
          ${r.icons?.length ? `<span class="gb-row-icons">${r.icons.slice(0, 9).map(i => pic(i)).join('')}</span>` : ''}${r.note ? `<em>${esc(r.note)}</em>` : ''}</span></button>`; }).join('')}
      ${bondView()}
      ${(() => { const no = goals.filter(g => g.state === 'no').slice(0, 3); return no.length ? `<div class="gb-left"><b>Ancora da sistemare</b><ul class="gd-goals">${no.map(g => goalRow(g)).join('')}</ul></div>` : S.use ? '<p class="gb-done">Copre tutto quello che hai chiesto.</p>' : ''; })()}
      <a class="gd-skip" href="#/b?${esc(query())}">Apri nel Builder</a></aside>`;
    lastBoard = now;
    return html;
  };
  function drawBanco() {
    fixes = [];
    setFit();
    const STEPS = steps(), { goals } = status(), n = STEPS.findIndex(s => s.k === step), [q, lead] = BHEAD[step], locked = !S.use, prev = STEPS[n - 1], next = STEPS[n + 1];
    root.style.setProperty('--art', S.sub?.image ? `url("${img(S.sub.image)}")` : 'none');
    const railIcon = { missione: S.anchor?.icon, armi: S.guns[0]?.icon, sotto: S.sub?.icon, eso: S.exo?.icon, manuf: S.relic?.icon };
    const filled = { missione: !!S.use, armi: S.guns.length === 3, sotto: !!S.sub, eso: !!S.exo, mod: ARMOR_SLOTS.some(s => S.mods[s].length), manuf: !!S.relic, stat: S.armor.length === 5, verifica: false };
    const pick = CHOICES[step], detail = step === 'sotto' ? subsAll() : step === 'missione' ? missioneBanco() : step === 'verifica' ? storyBanco() : VIEW[step]();
    root.innerHTML = `<nav class="gd-rail gb-rail" aria-label="Pezzi della build">${STEPS.map((s, i) => `<button type="button" data-step="${s.k}" class="${filled[s.k] ? 'set' : ''} ${s.k === step ? 'cur' : ''}" ${s.k === step ? 'aria-current="step"' : ''} ${locked && i ? 'disabled' : ''}><i>${filled[s.k] && railIcon[s.k] ? pic(railIcon[s.k]) : i + 1}</i><span>${s.t}</span></button>`).join('')}</nav>
      <div class="gd-grid gb-grid"><div class="gd-main"><header class="gd-head"><small>Passo ${n + 1} di ${STEPS.length} · ${BUILD_CLASSES[cls]}${S.use ? ` · ${esc(USES[S.use].label)}` : ''}${S.act ? ` · ${esc(S.act.name)}` : ''}</small><h1 tabindex="-1">${q}</h1><p>${lead}</p></header>
        ${pick ? `<section class="gb-choices"><h2 class="gb-lab">${profile ? 'Le tue scelte migliori' : 'Le scelte migliori'}<small>${profile ? 'tra quello che possiedi' : 'accedi per vedere le tue'}</small></h2>${pick()}</section>
          <details class="gb-more" ${open || moreOpen ? 'open' : ''}><summary>Tutte le opzioni, una per una</summary>${detail}</details>` : detail}</div>
        ${boardView(goals)}</div>
      <footer class="gd-foot">${prev ? `<button type="button" class="bx-ghost" data-step="${prev.k}">← ${prev.t}</button>` : '<span></span>'}
        <span class="gd-mini">${S.sub ? pic(S.sub.icon) : ''}${S.guns.map(g => pic(g.icon)).join('')}${S.exo ? pic(S.exo.icon) : ''}</span>
        ${next ? `<button type="button" class="bx-cta" data-step="${next.k}" ${locked ? 'disabled' : ''}>${next.t} →</button>` : `<a class="bx-cta" href="#/b?${esc(query())}">Apri nel Builder</a>`}</footer>`;
    root.querySelector('.gd-rail .cur')?.scrollIntoView({ block: 'nearest', inline: 'center' });
    loadShots();
  }

  const root = document.createElement('div');
  root.className = BANCO ? 'bx gd gb' : 'bx gd';
  root.addEventListener('toggle', (e) => { if (e.target.matches?.('.gb-more')) moreOpen = e.target.open; }, true);
  $app.replaceChildren(root);

  // ---------- disegno ----------
  function draw() {
    if (BANCO) return drawBanco();
    fixes = [];
    setFit();
    const STEPS = steps(), { goals } = status(), n = STEPS.findIndex(s => s.k === step), of = (k) => goals.filter(g => g.step === k);
    const real = goals.length, ok = goals.filter(g => g.state === 'ok').length, [q, lead] = HEAD[step];
    const prev = STEPS[n - 1], next = STEPS[n + 1], here = of(step);
    root.style.setProperty('--art', S.sub?.image ? `url("${img(S.sub.image)}")` : 'none');
    const state = (k) => { if (k === 'verifica') return ''; const l = of(k); return !l.length ? '' : l.every(g => g.state === 'ok') ? 'ok' : l.some(g => g.state === 'no') ? (l.some(g => g.state === 'ok') ? 'part' : '') : 'warn'; };
    const body = VIEW[step]();
    const todo = here.filter(g => g.state !== 'ok'), mission = step === 'missione', ready = mission ? !!S.use : filled(step);
    root.innerHTML = `<nav class="gd-rail" aria-label="Passi">${STEPS.map((s, i) => `<button type="button" data-step="${s.k}" class="${state(s.k)} ${s.k === step ? 'cur' : ''}" ${s.k === step ? 'aria-current="step"' : ''}><i>${state(s.k) === 'ok' ? '✓' : i + 1}</i><span>${s.t}</span></button>`).join('')}</nav>
      <div class="gd-grid"><div class="gd-main"><header class="gd-head"><small>Passo ${n + 1} di ${STEPS.length} · ${BUILD_CLASSES[cls]}${S.use ? ` · ${esc(USES[S.use].label)}` : ''}${S.act ? ` · ${esc(S.act.name)}${S.act.levels.length > 1 && S.brief ? `, ${esc(S.brief.label)}` : ''}` : ''}</small><h1 tabindex="-1">${q}</h1><p>${lead}</p></header>
        ${body}
        ${!mission && step !== 'verifica' && ready && todo.length ? `<section class="gd-target"><h2>Si può migliorare</h2><ul class="gd-goals">${todo.map(g => goalRow(g)).join('')}</ul></section>` : ''}</div>
        <aside class="gd-side"><h2>La tua build</h2>
          ${STEPS.filter(s => s.k !== 'verifica').map(s => { const x = tale(s.k), no = S.use ? of(s.k).filter(g => g.state === 'no').length : 0, set = s.k === 'missione' ? !!S.use : filled(s.k);
            return `<button type="button" class="gd-sg ${s.k === step ? 'cur' : ''} ${x.name ? '' : 'empty'}" data-step="${s.k}"><small>${s.t}</small><b>${x.icon ? pic(x.icon) : ''}${esc(x.name || 'Da scegliere')}</b>${set && no && s.k !== 'missione' ? `<span class="no">${no === 1 ? 'Una cosa da migliorare' : `${no} cose da migliorare`}</span>` : ''}</button>`; }).join('')}
          <a class="gd-skip" href="#/b?${esc(S.sub || S.exo || S.guns.length ? query() : `indosso=1&c=${cls}`)}">Salta la guida e apri il Builder</a></aside></div>
      <footer class="gd-foot">${prev ? `<button type="button" class="bx-ghost" data-step="${prev.k}">← ${prev.t}</button>` : '<span></span>'}
        <span class="gd-mini">${S.sub ? pic(S.sub.icon) : ''}${S.guns.map(g => pic(g.icon)).join('')}${S.exo ? pic(S.exo.icon) : ''}<em>${S.use ? `${ok} di ${real} traguardi` : ''}</em></span>
        ${next ? `<button type="button" class="bx-ghost" data-step="${next.k}">${ready ? '' : 'Salta e vai avanti: '}${next.t} →</button>` : `<a class="bx-cta" href="#/b?${esc(query())}">Apri nel Builder</a>`}</footer>`;
    root.querySelector('.gd-rail .cur')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }

  // Dopo un cambio il fuoco e lo scorrimento restano dov'erano.
  const act = async (sel, fn) => { fn(); await changed(); if (sel) root.querySelector(sel)?.focus({ preventScroll: true }); };
  // Passando su un legame si accendono sul banco i pezzi che lo formano.
  const lightBond = (e) => { const b = e.target.closest?.('.gb-bond'), board = root.querySelector('.gb-board'); if (!board) return;
    const want = b ? b.dataset.rows.split(' ') : [];
    board.classList.toggle('bonding', !!b);
    board.querySelectorAll('.gb-row').forEach(r => r.classList.toggle('lit', want.includes(r.dataset.row))); };
  root.addEventListener('mouseover', lightBond); root.addEventListener('focusin', lightBond);
  root.addEventListener('mouseleave', () => lightBond({ target: root }));
  root.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    const d = b.dataset, flip = (key, k) => { S[key] = S[key].includes(k) ? S[key].replace(k, '') : S[key] + k; };
    if (d.step) return go(d.step);
    if (d.fix != null) return act('', fixes[Number(d.fix)].run);
    if (d.ask) { ask = d.ask; if (ask === 'start') picked = false; draw(); return; }
    if (d.where) { ask = ''; picked = true; open = null; ideas = null;
      if (d.where === 'act') { where = 'act'; ask = 'where'; open = { kind: 'act', key: '1' }; if (!actList && !await loadActs()) return; draw(); return; }
      where = d.where; if (S.act) await loadActivity('');
      return act('.gd-do .bx-cta, [data-use]', () => { if (d.where === 'l') roam(); else if (S.use === 'l') { S.use = ''; S.needs = ''; } }); }
    if (d.kind != null) { startKind = d.kind; picked = !d.kind; ask = d.kind ? 'start' : ''; open = null; if (!d.kind || S.anchor?.kind !== d.kind) return act(`[data-kind="${d.kind}"]`, () => { S.anchor = null; ideas = null; }); draw(); return; }
    if (d.start) return act('.gd-anchor button, [data-start].on', () => { const g = d.start.startsWith('w:') && extra.get(`c${d.start.slice(2)}`); if (g && !pool.some(x => x.id === g.id)) setGun(g); applyAnchor(anchorOf(d.start)); open = null; ask = ''; });
    if (d.level != null) { await loadActivity(d.level); open = null; ideas = null; ask = ''; picked = true; where = d.level ? '' : 'x'; if (d.level && S.use === 'l') S.use = '';
      return act('.gd-act button', () => { if (!S.brief) return; S.use ||= 'i'; const want = `osm${S.brief.champions.length ? 'e' : ''}`; if (S.use === 'i') S.needs = letters(S.needs + (S.needs ? (S.brief.champions.length ? 'e' : '') : want), needsFor('i')); }); }
    if ('acts' in d) { if (await loadActs()) draw(); return; }
    if ('ideas' in d) { ideas = findIdeas(); draw(); root.querySelector('[data-idea]')?.focus({ preventScroll: true }); return; }
    if (d.idea) { const i = ideas[Number(d.idea)]; useIdea(i); await changed(); return go(steps()[1].k); }
    if ('regoal' in d) return act('', () => { S.targets = [...S.goal]; dropArmor(); });
    if ('upgrade' in d) return act('', () => useSet(upgrade().set));
    if ('propose' in d) return act('[data-propose]', () => { open = null; PROPOSE[step](); });
    if (d.cls) { if (Number(d.cls) !== cls) { const q = new URLSearchParams({ passo: 'missione', c: d.cls }); if (S.use) q.set('u', S.use); if (S.needs) q.set('q', S.needs); if (S.threats) q.set('v', S.threats); if (S.at) q.set('at', S.at); location.hash = `${ROUTE}?${q}`; } return; }
    if (d.use) return act(`[data-use="${d.use}"]`, () => { ideas = null; ask = ''; S.use = d.use; S.needs = letters(S.needs || 'os', needsFor(d.use)); if (d.use === 'l') roam(); if (S.targets.some(Boolean)) PROPOSE.stat(); });
    if (d.need) return act(`[data-need="${d.need}"]`, () => { ideas = null; flip('needs', d.need); });
    if (d.threat) return act(`[data-threat="${d.threat}"]`, () => flip('threats', d.threat));
    if (d.open) { const [kind, key] = d.open.split(':'); open = open?.kind === kind && open.key === key ? null : { kind, key }; if (kind === 'act' && open && !actList && !await loadActs()) return; draw(); root.querySelector(`[data-open="${d.open}"]`)?.focus({ preventScroll: true }); return; }
    if (d.gun) { const g = pool.find(x => x.key === d.gun) || extra.get(d.gun); return g && act(`[data-open="gun:${g.slot}"]`, () => { setGun(g); open = null; }); }
    if (d.sub) return act(`[data-sub="${d.sub}"]`, () => { const s = subs.find(x => x.id === d.sub); if (s !== S.sub) freshSub(s); });
    if (d.plug) return act(`[data-plug="${d.plug}"]`, () => { const [k, h] = d.plug.split(':'), x = S.sub.sockets.find(s => s.k === k), on = S.sel[k] || []; touch(k); S.sel[k] = x.count === 1 ? [h] : on.includes(h) ? on.filter(o => o !== h) : [...on, h]; trimFrags(); });
    if ('unpair' in d) return act('h1', () => { const p = S.paired; touch(p.k); S.sel = p.was; trimFrags(); });
    if (d.exo != null) return act('h1', () => setExo(data.exoticArmor.find(x => x.id === d.exo) || null));
    if (d.spirits) return act(`[data-spirits="${d.spirits}"]`, () => { S.spirits = d.spirits.split('.'); dropArmor(); });
    if (d.mod) return act(`[data-mod="${d.mod}"]`, () => { const [s, h] = d.mod.split(':'); S.mods[s].push(data.mods[s].find(m => m.hash === h)); });
    if (d.modDel) return act('', () => { const [s, i] = d.modDel.split(':'); S.mods[s].splice(Number(i), 1); });
    if (d.relic) return act(`[data-relic="${d.relic}"]`, () => { S.relic = data.artifacts.find(A => A.id === d.relic); S.art = relicList().find(x => x.A === S.relic).f.perks.map(p => p.hash); });
    if (d.art) return act(`[data-art="${d.art}"]`, () => { S.art = S.art.includes(d.art) ? S.art.filter(h => h !== d.art) : [...S.art, d.art]; });
    if (d.up) return act(`[data-up="${Number(d.up) - 1}"]`, () => { const o = [...(S.order || '012345')], n = Number(d.up); [o[n - 1], o[n]] = [o[n], o[n - 1]]; S.order = o.join(''); dropArmor(); });
    if (d.t) return act(`[data-t="${d.t}"]`, () => { const [i, v] = d.t.split(':').map(Number); S.targets = S.targets.map((x, k) => k === i ? Math.max(0, Math.min(200, Math.round((x + v) / 10) * 10)) : x); S.goal = [...S.targets]; dropArmor(); });
    if (d.bset) return act(`[data-bset="${d.bset}"]`, () => { const [h, n] = d.bset.split(':'), now = wantSets(), was = now[h] === Number(n); delete now[h];
      // In quattro posti ci stanno un bonus da 4, o due da 2.
      S.sets = was ? toText(now) : Number(n) > 2 ? d.bset : toText(Object.fromEntries([...Object.entries(now).filter(([, k]) => k === 2).slice(-1), [h, 2]])); dropArmor(); });
    if (d.set) return act('', () => { const r = kits().results[Number(d.set)]; S.sets = r.sets; useSet(r); });
    if ('pair' in d) { // stessa sottoclasse, esotica e armi; il resto si rifà per l'altro momento
      const to = S.use === 'i' ? 'd' : 'i', q = new URLSearchParams(query());
      for (const k of ['q', 'v', 'd', 'z', 'r', 't', 'tg', 'o', 'b', 'm', 'k', 'l', 'n']) q.delete(k);
      q.set('u', to); q.set('a', S.guns.filter(g => g.it).map(g => g.key).join('.'));
      location.hash = `${ROUTE}?passo=missione&${q}`;
    }
  });
  // Ricerca di un'arma per nome, anche tra quelle che non si possiedono.
  const extra = new Map();
  let timer, asked = 0;
  root.addEventListener('input', (e) => {
    if (e.target.matches('[data-filter]')) { const q = e.target.value.trim().toLowerCase(); e.target.nextElementSibling.querySelectorAll('[data-find]').forEach(b => { b.hidden = !!q && !b.dataset.find.includes(q); }); return; }
    const inp = e.target.closest('[data-q]');
    if (!inp) return;
    clearTimeout(timer);
    const q = inp.value.trim(), slot = inp.dataset.q, n = ++asked, box = inp.parentElement.querySelector('[data-found]'), ranked = inp.parentElement.querySelector('[data-ranked]');
    if (q.length < 2) { box.hidden = true; ranked.hidden = false; return; }
    timer = setTimeout(async () => {
      const others = S.guns.filter(x => x.slot !== slot), any = slot === '*', own = pool.filter((g, i, l) => (any ? l.findIndex(x => x.name === g.name) === i : g.slot === slot) && g.name.toLowerCase().includes(q.toLowerCase())), names = new Set(own.map(g => g.name));
      const rows = (await ctx.api(`search?sec=armi&dedupe=1&limit=12&q=${encodeURIComponent(q)}`)).rows.filter(r => !names.has(r.name));
      const far = (await Promise.all(rows.map(r => get(`builder-weapon/${r.id}`).catch(() => null)))).filter(d => d && (any || d.slot === slot)).map(d => catalogGun(d));
      if (n !== asked || !document.contains(box)) return;
      far.forEach(g => extra.set(g.key, g));
      if (any) box.innerHTML = [...own, ...far].map(g => pickRow('start', `w:${g.id}`, g.icon, g.name, [g.type, g.element, !g.it && profile ? 'non ce l\'hai' : ''].filter(Boolean).join(' · '), '', false)).join('') || '<p class="gd-note">Nessuna arma con questo nome.</p>';
      else box.innerHTML = [...own, ...far].map(g => { const r = rateWeapon(g, others, S); if (!g.it && profile) r.why.unshift(['no', 'Non ce l\'hai']); return gunRow(g, r); }).join('') || '<p class="gd-note">Nessuna arma con questo nome in questo slot.</p>';
      box.hidden = false; ranked.hidden = true;
    }, 250);
  });
  draw();
}
