// Il Builder come conversazione (#/b-nuovo): dici da cosa vuoi partire, lo Spettro ti spiega il pezzo e ti chiede dove portarlo.
// Non c'è un'intelligenza artificiale: ogni frase esce dai testi del gioco e dai legami tra i pezzi (build-links.js). Per ora solo scheletro.
// Le tappe vanno in quest'ordine, e non si saltano in avanti: esotiche, armi, sottoclasse, armature, mod, manufatto (builder-tappe.js per le ultime).
// Mod e manufatto vengono dopo perché potenziano una build che c'è già.
// Tutto sta nell'indirizzo: ?s=tappa & at=attività & sb=sottoclasse & c=classe & p=pezzi scelti & t=strada aperta & m=pezzi messi da parte & v=confronto & k=tipo di pezzo che sfogli & n=giro di proposte. Non si scrive mai: si sceglie tra proposte.
import { piece, links, describe, roads, mixed, forGun, numbers, covered } from './build-links.js';
import { hold, mergeKws, kwsIn } from './keyword-marks.js';
import { rolesOf, SOURCE } from './build-rules.js';
import { setScene, whyHtml, shortWhy, gives, plan, sides, EFFECT, JOB, clean, clip } from './build-why.js';
import { rateWeapon } from './guide-rules.js';
import { moves } from './build-moves.js';
import { exoticNeeds, answered, wakes, orList } from './exotic-needs.js';
import { CHARACTERS } from './characters.js';
import { armorStage, modStage, artStage, endStage, goalIn, setsOn, SLOT5, CHAMP } from './builder-tappe.js';

const STAGES = [['cuore', 'Esotiche'], ['armi', 'Armi'], ['sotto', 'Sottoclasse'], ['armature', 'Armature'], ['mod', 'Mod'], ['manuf', 'Manufatto'], ['fine', 'Controllo']];
const SLOTS = { kinetic: 'cinetica', energy: 'energetica', power: 'pesante' }, SUBKINDS = ['super', 'natura', 'frammento', 'granata', 'melee', 'classe'];
const EL = [[/arco/, 'arco'], [/solar/, 'solare'], [/vuoto/, 'vuoto'], [/stasi/, 'stasi'], [/telascura/, 'telascura']], elOf = (t = '') => EL.find(([re]) => re.test(t.toLowerCase()))?.[1] || '';
const EL_NAME = (e = '') => /cinetic/i.test(e) ? 'cinetica' : e.toLowerCase(), EL_SAY = { arco: 'Arco', solare: 'Solare', vuoto: 'Vuoto', stasi: 'Stasi', telascura: 'Telascura', cinetica: 'Cinetica' }, AMMO_SAY = { 1: 'Munizioni primarie', 2: 'Munizioni speciali', 3: 'Munizioni pesanti' }, STAT6 = ['Armi', 'Salute', 'Classe', 'Granata', 'Super', 'Corpo a corpo'];
const KINDS = { arma: 'Un\'arma esotica', armatura: 'Un\'armatura esotica', super: 'La super', natura: 'Una natura', frammento: 'Un frammento', granata: 'La granata', melee: 'Il corpo a corpo', classe: 'L\'abilità di classe' };
const KIND = { arma: 'Arma', armatura: 'Armatura esotica', super: 'Super', granata: 'Granata', melee: 'Corpo a corpo', classe: 'Abilità di classe', natura: 'Natura', frammento: 'Frammento' };
const ASIDE = 8; // di più non si confrontano a occhio
const CLASS = ['Titano', 'Cacciatore', 'Stregone'];
const kindOf = (t = '') => /^(super|abilità super)/i.test(t) ? 'super' : /^granata/i.test(t) ? 'granata' : /^corpo a corpo/i.test(t) ? 'melee' : /^abilità di classe/i.test(t) ? 'classe' : /^natura/i.test(t) ? 'natura' : /^frammento/i.test(t) ? 'frammento' : '';
let stayAt = null; // mettere da parte un pezzo non deve far saltare la pagina
const SAID = new Map(); // i testi di Clarity delle esotiche, letti solo per il confronto
const memo = new Map(); // un catalogo per classe: non cambia finché la pagina è aperta

/** Tutti i pezzi di una classe, pronti per ragionare. */
async function catalog(cls, ctx) {
  const { api } = ctx, data = await api(`builder?cls=${cls}`);
  const defs = await Promise.all(data.subclasses.map(s => api(`def/${ctx.ITEM_TBL}/${s.id}`).then(d => d.item))), raw = new Map();
  for (const e of data.exoticArmor) raw.set(e.id, { id: e.id, kind: 'armatura', name: e.name, icon: e.icon, exotic: true, slot: e.slot, text: (e.effect || []).map(x => x.text).join('\n') });
  for (const e of data.exoticWeapons) raw.set(e.id, { id: e.id, kind: 'arma', name: e.name, icon: e.icon, exotic: true, slot: e.slot, type: e.type_name, sub: e.sub, element: e.element, ammo: e.ammo, frame: e.frame, stops: e.stops, text: (e.effect || []).map(x => x.text).join('\n') });
  data.subclasses.forEach((s, i) => { const kinds = defs[i].sockets.flatMap(c => c.sockets).filter(x => ctx.pickable(defs[i], x)).flatMap(x => x.plugs).map(p => p.type || ''), own = kinds.some(t => /prismatic/i.test(t)) ? '' : kinds.map(elOf).find(Boolean) || ''; // "Super abilità" non dice l'elemento: è quello della sottoclasse
    for (const p of defs[i].sockets.flatMap(c => c.sockets).filter(x => ctx.pickable(defs[i], x)).flatMap(x => x.plugs)) { const kind = kindOf(p.type), key = `${kind}/${p.name}`, old = raw.get(key); if (!kind || !p.name) continue; // la stessa barricata sta in più sottoclassi: un pezzo solo
    if (old) { if (!old.subs.includes(s.id)) { old.subs.push(s.id); old.hashBy[s.id] = p.hash; } } else raw.set(key, { id: p.hash, el: elOf(p.type) || own, hashBy: { [s.id]: p.hash }, cap: p.cap || 0, stats: ctx.ARMOR_STATS.map(h => p.stats?.[h] || 0), kind, name: p.name, icon: p.icon, type: p.type, subs: [s.id], text: p.effect || p.description || '', clarity: p.clarity }); } });
  const ids = [...raw.values()].map(r => r.id), kw = {}, parts = [];
  for (let i = 0; i < ids.length; i += 80) parts.push(api(`kwfor?ids=${ids.slice(i, i + 80).join(',')}`));
  for (const r of await Promise.all(parts)) Object.assign(kw, r);
  const subs = new Map(data.subclasses.map((s, i) => { const l = defs[i].sockets.flatMap(c => c.sockets).filter(x => ctx.pickable(defs[i], x)), plugs = l.flatMap(x => x.plugs), prism = plugs.some(p => /prismatic/i.test(p.type || ''));
    return [s.id, { id: s.id, name: s.name, icon: s.icon, prism, elements: [...new Set(plugs.map(p => elOf(p.type)).filter(Boolean))].slice(0, prism ? 6 : 1), sockets: l.map(x => ({ k: ctx.sockKey(x), count: x.count || 1, initial: x.initial, hashes: new Set(x.plugs.map(p => p.hash)) })) }]; }));
  return { data, sub: subs, effects: new Map([...data.exoticArmor, ...data.exoticWeapons].map(e => [e.id, (e.effect || []).map(x => x.name)])), subs: new Map(data.subclasses.map(s => [s.id, s.name])), all: [...raw.values()].map(r => piece(r, kw[r.id])) };
}

/** Le esotiche da cui si può partire: { id, name, icon, type, cls }. cls -1: va bene a tutte le classi. */
export async function starters(ctx) {
  const d = await Promise.all([0, 1, 2].map(c => ctx.api(`builder?cls=${c}`))), s = (e, cls) => ({ id: e.id, name: e.name, icon: e.icon, type: e.type_name, cls });
  return [...d[0].exoticWeapons.map(e => s(e, -1)), ...d.flatMap((x, c) => x.exoticArmor.map(e => s(e, c)))];
}

export async function viewChat(params, ctx) {
  const { $app, esc, img } = ctx, P = (k) => params.get(k) || '', nums = (k, n) => P(k).split('.').filter(h => /^\d+$/.test(h)).slice(0, n);
  const ids = nums('p', 24), cls = params.get('c'), aside = [...new Set(nums('m', 40).filter(h => !ids.includes(h)))].slice(0, ASIDE);
  const state = { at: P('at'), c: cls, s: P('s'), sb: P('sb'), p: ids.join('.'), st: P('st'), a: P('a'), sm: P('sm'), tn: P('tn'), d: P('d'), z: P('z'), r: P('r'), m: aside.join('.'), ch: P('ch'), f: P('f'), gt: /^[igpd]_\d+(\.\d+){5}_\d{0,6}$/.test(P('gt')) ? P('gt') : '', gb: /^[\d:,]+$/.test(P('gb')) ? P('gb') : '' }, hero = CHARACTERS.find(x => x.id === state.ch) || null;
  const url = (o) => { const q = new URLSearchParams(); for (const [k, v] of Object.entries({ ...state, ...o })) if (v != null && v !== '') q.set(k, v); return `#/b-nuovo?${q}`; };
  const pic = (x) => x.icon ? `<img src="${img(x.icon)}" alt="" width="32" height="32" loading="lazy">` : '';
  const ghost = (html) => `<div class="bn-msg"><b class="bn-who">Spettro</b>${html}</div>`, me = (text) => `<div class="bn-msg me"><b class="bn-who">Tu</b><p>${esc(text)}</p></div>`;
  const act = /^\d+$/.test(state.at) ? await ctx.api(`brief/${state.at}`).catch(() => null) : null, brief = act?.levels.find(l => l.hash === state.at) || null, place = act ? `${act.name}${act.levels.length > 1 && brief ? `, ${brief.label}` : ''}` : '';

  if (!['0', '1', '2'].includes(cls)) {
    const first = (await starters(ctx)).find(x => x.id === ids[0]), what = first?.name || place; if (ctx.stale()) return;
    $app.innerHTML = `<div class="bn"><p class="bn-back"><a href="#/b-nuovo">← Ricomincia</a></p><h1>${esc(what || 'Nuova build')}</h1>${me(`Partiamo da ${what || 'qui'}.`)}
      ${ghost(`<p>Con chi la giochi? Ogni classe la porta da una parte diversa.</p><div class="bn-opts">${CLASS.map((n, i) => `<a class="bn-opt" href="${esc(url({ c: i }))}"><b>${n}</b></a>`).join('')}</div>`)}</div>`;
    return;
  }
  if (!memo.has(cls)) { $app.innerHTML = '<div class="loading">Leggo i pezzi del gioco…</div>'; memo.set(cls, catalog(cls, ctx).catch(e => { memo.delete(cls); throw e; })); }
  const [cat, profile, used] = await Promise.all([memo.get(cls), ctx.profileOrNull(), ctx.api('usage').catch(() => ({ guns: {} }))]);
  // Un'arma può meritare il posto anche senza legami: se in tanti la portano nei contenuti difficili, regge da sola. È una spinta, non una scelta fatta.
  const share = (p) => used.guns[p.name] || 0, strong = (p) => share(p) >= 2, liked = (p) => `La usano ${Math.round(share(p))} giocatori su 100 in incursioni e segrete`;
  const mineAll = !profile ? [] : [...profile.vault, ...profile.characters.flatMap(c => [...c.weapons, ...c.armor, ...c.carried])], mine = new Map(); for (const it of mineAll) if (!mine.has(it.name) || (it.power || 0) > (mine.get(it.name).power || 0)) mine.set(it.name, it); // la copia più potente
  const elIcon = Object.fromEntries(mineAll.filter(it => it.elementIcon).map(it => [EL_NAME(it.element), it.elementIcon]));
  const guns = profile ? await ownedGuns(profile, mineAll, ctx) : [];
  if (ctx.stale()) return;
  const all = [...cat.all.map(p => ({ ...p, owned: p.exotic && mine.has(p.name), ...(p.exotic && mine.has(p.name) ? { power: mine.get(p.name).power, tier: mine.get(p.name).gearTier, base: mine.get(p.name).base } : {}) })), ...guns], byId = new Map(all.map(p => [p.id, p])), have = ids.map(h => byId.get(h)).filter(Boolean);
  // Un personaggio appena scelto: i suoi pezzi entrano subito, già bloccati.
  if (hero && !ids.length) { const sup = hero.super && all.find(p => p.kind === 'super' && hero.super.test(p.name)), l = [all.find(p => p.exotic && p.name === hero.gun), all.find(p => p.exotic && p.name === hero.armor), sup].filter(Boolean);
    location.replace(url({ p: l.map(p => p.id).join('.'), f: l.map(p => p.id).join('.'), sb: sup ? sup.subs.find(s => !cat.sub.get(s).prism) || '' : '' })); return; }
  // La stessa granata ha un codice diverso in ogni sottoclasse: chi arriva dal Builder del gioco porta quelli.
  const alias = new Map(cat.all.flatMap(p => Object.values(p.hashBy || {}).map(h => [h, p.id]))), clean4 = [...new Set(ids.map(h => byId.has(h) ? h : alias.get(h)).filter(Boolean))];
  if (clean4.join() !== ids.join() && clean4.length) { location.replace(url({ p: clean4.join('.') })); return; }
  if (!have.length && !act) { location.replace('#/b-nuovo'); return; }
  const locked = new Set(state.f.split('.').filter(h => ids.includes(h)));

  // ---------- che cosa può ancora entrare ----------
  const sub = cat.sub.get(state.sb) || null, caps = have.filter(h => h.kind === 'natura').reduce((n, p) => n + (p.cap || 0), 0);
  const MAX = { armatura: 1, super: 1, granata: 1, melee: 1, classe: 1, natura: 2, frammento: Math.min(6, caps) };
  const why = (p) => { if (have.some(h => h.id === p.id)) return 'c\'è già';
    if (p.kind === 'arma') { const ex = p.exotic && have.find(h => h.kind === 'arma' && h.exotic), same = have.find(h => h.kind === 'arma' && h.slot === p.slot); return ex ? `c'è già ${ex.name}: si porta una sola arma esotica` : same ? `il posto ${SLOTS[p.slot]} è di ${same.name}` : ''; }
    const n = have.filter(h => h.kind === p.kind); if (n.length >= MAX[p.kind]) return p.kind === 'frammento' && !caps ? 'prima servono le nature' : `quel posto è preso da ${n.map(x => x.name).join(' e ')}`;
    return p.subs && sub && !p.subs.includes(sub.id) ? 'è di un\'altra sottoclasse' : ''; };
  const free = all.filter(p => !why(p)), myGuns = have.filter(h => h.kind === 'arma'), slotsLeft = Object.keys(SLOTS).filter(s => !myGuns.some(g => g.slot === s));

  // ---------- la build, come la leggono i voti ----------
  const armor = ctx.ownedArmorOf(profile, Number(cls)), wear = SLOT5.map(s => armor.find(p => p.slot === s && state.a.split('.').includes(p.instanceId))).filter(Boolean), relic = cat.data.artifacts.find(A => A.id === state.z) || null;
  const exo = have.find(h => h.kind === 'armatura') || null, plugs = have.filter(p => p.subs), elements = !sub ? [] : sub.prism ? [...new Set(plugs.map(p => elOf(p.type)).filter(Boolean))] : sub.elements;
  const wants = exoticNeeds(exo, cat.all); // la super o l'abilità senza cui l'armatura esotica resta spenta
  const kit = !sub ? {} : Object.fromEntries([['melee', 'melee'], ['grenade', 'granata'], ['super', 'super']].map(([k, n]) => [k, !sub.prism ? sub.elements : [...new Set(plugs.filter(p => p.kind === n).map(p => elOf(p.type)).filter(Boolean))]]));
  const needs = act ? `osm${brief?.champions.length ? 'e' : ''}` : 'os', B = { goal: state.gt ? (([st, g, o]) => ({ st, t: g.split('.').map(Number), order: o.length === 6 ? o : '012345' }))(state.gt.split('_')) : null, cls: Number(cls), data: cat.data, profile, armor, wear, have, guns: myGuns, sub: sub?.id, prism: !!sub?.prism, elements, exo, brief, needs, st: /^[igpd]$/.test(state.st) ? state.st : '', relic,
    sm: /^[0-5](\.[0-5]){0,4}$/.test(state.sm) ? state.sm.split('.').map(Number) : [], tn: state.tn.split('.'), bonus: [0, 1, 2, 3, 4, 5].map(i => plugs.reduce((n, p) => n + (p.stats?.[i] || 0), 0)), optimizeArmor: ctx.optimizeArmor, tuneDelta: ctx.tuneDelta,
    mods: Object.fromEntries(SLOT5.map((s, i) => [s, (state.d.split('-')[i] || '').split('.').map(h => cat.data.mods[s].find(m => m.hashes.includes(h))).filter(Boolean).slice(0, 3)])) };
  // Le condizioni: "quando equipaggi una super ad arco" vale solo se nella build c'è.
  B.art = !relic ? [] : relic.tiers.flatMap(t => t.perks.map(p => ({ ...p, grade: t.grade }))).filter(p => state.r.split('.').includes(p.hash)).slice(0, 7);
  // Contano anche mod, manufatto e bonus dei set: le sfere di Potere, per esempio, arrivano quasi sempre dalle mod.
  const extra = [...B.art.map(p => ({ name: p.name, kws: p.kws || p.marks || [] })), ...[...new Set(Object.values(B.mods).flat())].map(m => ({ name: m.name, kws: kwsIn(m.description) })), ...setsOn(B, wear).map(b => ({ name: b.name, kws: kwsIn(b.description) }))];
  const scene = [...have, ...extra, ...(sub ? [{ kind: 'sotto', els: sub.elements, prism: sub.prism }] : [])];
  setScene(scene); for (const p of all) hold(p, scene);
  B.rate = { use: B.st || 'i', needs, weapons: myGuns, others: have, own: have, targets: [], alive: covered(have).vivo.length > 0, elements, prism: !!sub?.prism, kit, brief, subId: sub?.id };
  const boss = (g) => rolesOf(g).includes('boss');
  Object.assign(B, { all, locked, wants, subNames: cat.subs, hero, top: Math.max(0, ...guns.map(g => g.power)), rateGun: (p, rest) => rateWeapon({ ...p, fit: Math.min(14, have.filter(h => h.kind !== 'arma' || rest.includes(h)).flatMap(h => links(h, p)).reduce((n, x) => n + x.weight, 0) * 0.7) + (strong(p) ? Math.min(8, 3 + share(p) * 0.3) : 0), fitWhy: [] }, rest, { ...B.rate, weapons: rest }).score });

  // ---------- a che punto siamo ----------
  // Non si va avanti senza la base: armature dopo la sottoclasse, mod dopo le armature, manufatto per ultimo.
  const reach = !sub ? 2 : !have.some(p => p.kind === 'super') ? 2 : profile ? (wear.length === 5 ? 6 : 3) : B.st ? 6 : 3;
  const step = Math.min(reach, Math.max(0, STAGES.findIndex(([k]) => k === state.s))), stage = STAGES[step][0], turn = Math.max(0, Number(P('n')) || 0), kind = P('k'), topic = P('t');
  const missExo = [!myGuns.some(g => g.exotic) && 'arma', !exo && 'armatura'].filter(Boolean);
  const ALLOW = { cuore: (p) => p.exotic && missExo.includes(p.kind), armi: (p) => p.kind === 'arma' && !p.exotic, sotto: (p) => SUBKINDS.includes(p.kind) }[stage] || (() => false);
  const list = free.filter(ALLOW), view = { t: topic, k: kind, n: P('n') }, kept = aside.map(h => byId.get(h)).filter(Boolean);
  const opt = (href, title, small) => `<a class="bn-opt" href="${esc(href)}"><b>${title}</b><small>${small}</small></a>`;
  const keep = (id) => { const on = aside.includes(id); return on || aside.length < ASIDE ? `<a class="bn-keep" data-stay href="${esc(url({ ...view, m: (on ? aside.filter(h => h !== id) : [...aside, id]).join('.') }))}">${on ? 'Da parte ✓' : 'Metti da parte'}</a>` : ''; };
  // I dati che in gioco guardi per primi: elemento, potere, grado, munizioni.
  const facts = (p) => { const el = p.kind === 'arma' ? p.element : '', l = [p.kind === 'arma' && esc((p.type || '').replace(/ esotic\p{L}+/u, '')), el && `${elIcon[el] ? `<img class="bn-el" src="${img(elIcon[el])}" alt="" width="16" height="16">` : ''}${esc(EL_SAY[el] || el)}`, p.kind === 'arma' && AMMO_SAY[p.ammo], p.power && `Potere ${p.power}`, p.tier && `<span class="bn-tier" aria-label="Grado ${p.tier} su 5">${'◆'.repeat(p.tier)}${'◇'.repeat(Math.max(0, 5 - p.tier))}</span> Grado ${p.tier}`, p.grade && `Roll ${esc(p.grade)}`, p.exotic && profile && (p.owned ? 'La hai' : '<span class="no">Ti manca</span>')].filter(Boolean); return l.length ? `<span class="bn-facts">${l.map(x => `<i>${x}</i>`).join('')}</span>` : ''; };
  const statsOf = (v) => v?.some(Boolean) ? `<span class="bn-facts">${v.map((x, i) => x ? `<i>${STAT6[i]} ${x > 0 ? x : `<span class="no">${x}</span>`}</i>` : '').join('')}</span>` : '';
  const does = (p) => p.traits?.length ? `<details class="bn-more"><summary>Che cosa fanno i perk</summary>${p.traits.map(t => `<p><b>${esc(t.name)}</b>: ${esc(clean(t.text))}</p>`).join('')}</details>` : p.text ? `<details class="bn-more"><summary>Che cosa fa</summary><p class="bn-text">${esc(p.text)}</p></details>` : '';
  const card = (p, small) => `<div class="bn-card">${opt(url({ p: [...ids, p.id].join('.') }), `${pic(p)}${esc(p.name)}`, `${facts(p)}${p.kind === 'armatura' ? statsOf(p.base) : p.subs ? statsOf(p.stats) : ''}${small}`)}${does(p)}${keep(p.id)}</div>`;
  const why4 = (p) => whyHtml(p, have, esc);
  const design = () => { const m = plan(have, { champions: brief?.champions || [], boss: myGuns.filter(boss).map(g => g.name), stops: Object.fromEntries([1, 2, 3].map(c => [c, myGuns.filter(g => g.stops === c).map(g => g.name)])), prism: sub?.prism ? sides([...myGuns, ...plugs.map(p => ({ name: p.name, element: elOf(p.type) }))]) : null });
    return have.length < 2 ? '' : `<details class="bn-plan" ${step === 6 || window.innerWidth > 860 ? 'open' : ''}><summary>Perché questa build</summary><ul>${m.rows.map(r => `<li class="${r.by.length ? 'si' : 'no'}"><b>${esc(r.label)}</b> ${r.by.length ? esc(r.by.slice(0, 3).join(', ')) : esc(r.lack || 'manca ancora')}<small>${esc(r.why)}</small></li>`).join('')}</ul>${m.chain.length ? `<h3>Il giro che la tiene insieme</h3><ul>${m.chain.map(c => `<li><b>${esc(c.name)}</b>. ${esc(c.how)}.<small>${esc(c.gain)}</small></li>`).join('')}</ul>` : ''}<p class="bn-dim">Prima che cosa ti chiede il gioco, poi quale pezzo risponde: è il metodo della <a href="${SOURCE.url}" target="_blank" rel="noopener">${SOURCE.title} di ${SOURCE.author}</a>.</p></details>`; };
  const next = (text) => step < 6 ? `<a class="bn-go inline" href="${esc(url({ s: STAGES[step + 1][0] }))}">${text}</a>` : '';
  const acts = (...l) => `<p class="bn-acts">${l.filter(Boolean).join('')}</p>`, more = `<a href="${esc(url({ ...view, n: turn + 1 }))}">Fammene vedere altri</a>`, back = `<a href="${esc(url({}))}">Torno indietro</a>`;
  const tiesOf = (p) => { const l = have.flatMap(h => links(h, p)); return { says: [...new Set(l.map(x => x.say))], score: l.reduce((n, x) => n + x.weight, 0) + have.flatMap(h => moves(h, p)).reduce((n, x) => n + x.weight, 0) }; };
  const page = (l, n) => { const pages = Math.ceil(l.length / n) || 1; return l.slice((turn % pages) * n, (turn % pages) * n + n); };

  // ---------- quello che ci siamo detti ----------
  const kindName = (p) => p.kind === 'arma' && !p.exotic ? `Arma ${SLOTS[p.slot]}` : KIND[p.kind];
  const about = (p, before) => { const y = whyHtml(p, before, esc);
    return `<p>${pic(p)}<b>${esc(p.name)}</b> <span class="bn-dim">${esc(kindName(p))}</span></p>${facts(p)}${p.text ? `<details${before.length ? '' : ' open'}><summary>Che cosa fa</summary><p class="bn-text">${esc(p.text)}</p></details>` : ''}
      ${y || (before.length ? '<p class="bn-dim">Nei testi non trovo un legame con il resto. Va bene se ti piace usarlo.</p>' : '')}`; };
  const briefing = !act ? '' : me(`Partiamo da ${place}.`) + ghost(`<p><b>${esc(place)}</b></p><ul class="bn-why">${brief?.champions.length ? `<li>Campioni: ${brief.champions.map(c => CHAMP[c]).join(', ')}</li>` : '<li>Nessun campione segnalato</li>'}${brief?.shields.length ? `<li>Scudi: ${esc(brief.shields.join(', '))}</li>` : ''}</ul>`);
  const meet = hero ? me(`Voglio una build ispirata a ${hero.name}.`) + ghost(`<p>${esc(hero.why)}</p><p>${have.length ? 'Questi pezzi non li tocco: miglioro tutto il resto attorno a loro. Se vuoi liberarne uno, usa la lista.' : ''}</p>`) : '';
  const chat = have.map((p, i) => me(i || act ? `Mettiamo ${p.name}.` : `Partiamo da ${p.name}.`) + ghost(about(p, have.slice(0, i)))), old = chat.slice(0, -1), last = chat.slice(-1);
  const talk = step < 3 ? `${old.length > 1 ? `<details class="bn-old"><summary>Quello che abbiamo già scelto (${old.length})</summary>${meet}${briefing}${old.join('')}</details>` : meet + briefing + old.join('')}${last.join('')}` : '';

  // ---------- la domanda di adesso ----------
  const heart = () => {
    const extra = [...(brief?.champions || []).filter(c => !myGuns.some(g => g.stops === c)).map(c => ({ topic: `c-${c}`, label: `Fermare i campioni ${CHAMP[c]}`, items: list.filter(p => p.stops === c).map(p => ({ piece: p, says: [`${p.name} ferma i campioni ${CHAMP[c]}, e non solo: guarda anche che cosa fa`] })) })),
      ...(brief?.shields || []).filter(e => !myGuns.some(g => g.element === e)).map(e => ({ topic: `e-${e}`, label: `Rompere gli scudi: ${e}`, items: list.filter(p => p.kind === 'arma' && p.element === e).map(p => ({ piece: p, says: [`${p.name} è dello stesso elemento degli scudi`] })) }))].filter(w => w.items.length).map(w => ({ ...w, items: w.items.sort((a, b) => !!b.piece.owned - !!a.piece.owned) }));
    const solid = list.filter(p => p.kind === 'arma' && strong(p)).sort((a, b) => share(b) - share(a)).map(p => ({ piece: p, says: [`${liked(p)}: regge anche senza legami`] }));
    const ways = [...extra, ...roads(have, list), ...(solid.length ? [{ topic: 'forti', label: 'Un\'arma forte da sola', items: solid, need: true, missing: 0 }] : [])], open = ways.find(w => w.topic === topic), go = have.length ? next('Avanti: le altre armi') : '';
    if (!missExo.length) return ghost(`<p>Il cuore c'è: ${esc(have.filter(p => p.exotic).map(p => p.name).join(' e '))}. Ora troviamo le armi che le accompagnano: ognuna deve fare un lavoro che le altre non fanno.</p>${acts(go)}`);
    const need = missExo.map(k => k === 'arma' ? 'l\'arma esotica' : 'l\'armatura esotica').join(' e ');
    if (kind) { const l = list.filter(p => p.kind === kind).map(p => ({ p, t: tiesOf(p) })).sort((a, b) => b.t.score - a.t.score || !!b.p.owned - !!a.p.owned || a.p.name.localeCompare(b.p.name));
      return l.length ? me(`Scelgo io: ${KINDS[kind]?.toLowerCase()}.`) + ghost(`<p>Prima quelle che si legano alla build.</p><div class="bn-opts">${l.map(({ p, t }) => card(p, why4(p))).join('')}</div>${acts(back)}`)
        : me('Scelgo io.') + ghost(`<div class="bn-opts">${missExo.map(k => opt(url({ k }), KINDS[k], `${list.filter(p => p.kind === k).length} da sfogliare`)).join('')}</div>${acts(back)}`); }
    if (open) return me(open.label) + ghost(`<p>Quale senti più tua?</p><div class="bn-opts">${mixed(open.items, 4, turn).map(x => card(x.piece, `${why4(x.piece) || `${esc(x.says[0])}.`}${strong(x.piece) ? `<span class="bn-y">${esc(liked(x.piece))}.</span>` : ''}`)).join('')}</div>${acts(open.items.length > 4 && more, `<a href="${esc(url({}))}">Cambiamo strada</a>`)}`);
    const ties = ways.filter(w => !w.need), wants = ways.filter(w => w.need).sort((a, b) => b.missing - a.missing), line = []; while (ties.length || wants.length) line.push(...ties.splice(0, 3), ...wants.splice(0, 3));
    return ghost(`<p>${have.length ? `Ci manca ${need}: due esotiche che lavorano insieme sono la base.` : 'Attorno a quale esotica la costruiamo?'} Da che parte andiamo?</p><div class="bn-opts">${page(line, 6).map(w => opt(url({ t: w.topic }), esc(w.label), `${EFFECT[w.topic] ? `Che cosa ti dà: ${esc(EFFECT[w.topic][0])}. ` : JOB[w.topic.slice(2)] ? `Perché serve: ${esc(JOB[w.topic.slice(2)][1])}. ` : ''}${w.note ? `${esc(w.note)}. ` : ''}${w.items.length} da scegliere, per esempio ${esc(mixed(w.items, 2).map(x => x.piece.name).join(' o '))}`)).join('')}</div>${acts(line.length > 6 && `<a href="${esc(url({ n: turn + 1 }))}">Altre strade</a>`, `<a href="${esc(url({ k: 'tutto' }))}">Scelgo io</a>`)}${go ? acts(`<a href="${esc(url({ s: 'armi' }))}">Vado avanti senza</a>`) : ''}`);
  };
  const guard = () => { const l = []; if (!myGuns.some(boss)) l.push('un\'arma pensata per i danni al boss'); for (const c of brief?.champions || []) if (!myGuns.some(g => g.stops === c)) l.push(`chi ferma i campioni ${CHAMP[c]}`); return l; };
  const gunStage = () => {
    if (!profile) return ghost(`<p>Per proporti le armi leggendarie devo vedere le tue: <a href="#/me">accedi con Bungie</a>. Puoi anche andare avanti e metterle dopo.</p>${acts(next('Avanti: la sottoclasse'))}`);
    if (!slotsLeft.length) { const g = guard(); return ghost(`<p>Le tre armi ci sono: ${esc(myGuns.map(x => x.name).join(', '))}.</p>${g.length ? `<p class="no">Attenzione, manca ${esc(g.join(' e '))}. Puoi cambiare un'arma togliendola dalla lista.</p>` : '<p class="si">C\'è anche chi fa danni al boss.</p>'}${acts(next('Avanti: la sottoclasse'))}`); }
    const slot = slotsLeft.includes(kind.replace('tutte-', '')) ? kind.replace('tutte-', '') : slotsLeft[0], rated = list.filter(p => p.slot === slot).map(p => { const t = tiesOf(p); return { p, r: rateWeapon({ ...p, fit: Math.min(14, t.score * 0.7) + (strong(p) ? Math.min(8, 3 + share(p) * 0.3) : 0), fitWhy: [] }, myGuns, B.rate), ties: t.says.length }; }).sort((a, b) => b.r.score - a.r.score || b.p.power - a.p.power);
    const small = ({ p, r, ties }) => `${strong(p) || ties ? `<span class="bn-tag">${[ties && 'Si lega alla build', strong(p) && 'Forte da sola'].filter(Boolean).join(' · ')}</span>` : ''}${whyHtml(p, have, esc, false)}<span class="bn-y"><b>Il suo lavoro</b> ${strong(p) ? `<span class="si">${esc(liked(p))}.</span> ` : ''}${[...r.why.filter(([k]) => k === 'si').slice(0, 2), ...r.why.filter(([k]) => k !== 'si').slice(0, 1)].map(([k, x]) => `<span class="${k === 'info' ? '' : k}">${esc(x)}.</span>`).join(' ')}${p.traits?.[0] ? ` ${esc(p.traits[0].name)}: ${esc(clip(clean(p.traits[0].text).split(/(?<=\.)\s/)[0], 150))}` : ''}</span>`;
    const others = slotsLeft.length > 1 ? slotsLeft.filter(s => s !== slot).map(s => `<a href="${esc(url({ k: s }))}">Prima la ${SLOTS[s]}</a>`).join('') : '', g = guard();
    if (kind.startsWith('tutte-')) return me(`Scelgo io l'arma ${SLOTS[slot]}.`) + ghost(`<div class="bn-opts">${rated.slice(0, 80).map(x => card(x.p, small(x))).join('')}</div>${acts(back)}`);
    // Quattro alla volta, di tipo diverso: una scelta vera, non quattro copie della stessa idea.
    const seen = new Set(), names = rated.filter(x => !seen.has(x.p.name) && seen.add(x.p.name)), line = []; while (names.length && line.length < 40) { const types = new Set(); for (let i = 0; i < names.length && types.size < 4;) if (types.has(names[i].p.type)) i++; else { types.add(names[i].p.type); line.push(names.splice(i, 1)[0]); } }
    // Tra le prime quattro ce n'è sempre almeno una forte da sola, se ne hai una: è l'alternativa a quelle scelte per i legami.
    if (!line.slice(0, 4).some(x => strong(x.p))) { const i = line.findIndex(x => strong(x.p)); if (i > 3) line.splice(3, 0, line.splice(i, 1)[0]); }
    return ghost(`<p>${g.length && myGuns.length ? `<span class="no">Finora manca ${esc(g.join(' e '))}.</span> ` : ''}Che arma ${SLOTS[slot]} ti va?</p><div class="bn-opts">${page(line, 4).map(x => card(x.p, small(x))).join('')}</div>${acts(line.length > 4 && more, `<a href="${esc(url({ k: `tutte-${slot}` }))}">Scelgo io</a>`, others)}${acts(`<a href="${esc(url({ s: 'sotto' }))}">Vado avanti senza</a>`)}`);
  };
  const need = covered(have); if (myGuns.some(g => rolesOf(g).includes('clear'))) need.gruppi.push('armi');
  const worth = (p) => { const t = tiesOf(p), c = covered([p]); let s = t.score; const says = [...t.says], by = (j) => { const g = gives(p).find(x => x.job === j); return g ? `. ${g.text}` : ''; }; if (!need.vivo.length && c.vivo.length) { s += 8; says.push(`${p.name} ti tiene in vita, e finora non lo fa nessuno${by('vivo')}`); } if (!need.gruppi.length && c.gruppi.length) { s += 5; says.push(`${p.name} ripulisce i gruppi, e finora non lo fa nessuno${by('gruppi')}`); } const w = wakes(wants, have, p); if (w) s += w.weight; return { p, s: s + (p.cap || 0), says }; };
  const subStage = () => {
    if (!sub) { const l = [...cat.sub.values()].map(x => { const own = all.filter(p => p.subs?.includes(x.id)).map(worth).sort((a, b) => b.s - a.s), top = own.slice(0, 6), same = myGuns.filter(g => x.elements.includes(g.element)); return { x, s: top.reduce((n, w) => n + w.s, 0) * (x.prism ? 0.85 : 1) + same.length * 6, on: answered(wants, all, x.id), says: [...new Set([...(same.length ? [`Stesso elemento di ${same.map(g => g.name).join(' e ')}: le mod armoniche per ${same.length > 1 ? 'quelle armi' : 'quell\'arma'} costano meno energia, e te ne resta per altre`] : []), ...top.flatMap(w => w.says)])] }; }).sort((a, b) => b.on.length - a.on.length || b.s - a.s);
      // Prima di tutto si dice se qui l'armatura esotica fa il suo effetto.
      for (const o of l) if (wants.length) o.says.unshift(o.on.length ? `Fa lavorare ${exo.name}: qui c'è ${orList(o.on.map(n => n.say))}` : `Qui ${exo.name} resta in parte spenta: vuole ${orList(wants.map(n => n.say))}`);
      return ghost(`<p>${have.length ? 'Quale sottoclasse mettiamo sotto a tutto questo?' : 'Quale sottoclasse usiamo?'}</p><div class="bn-opts">${l.map(({ x, says }) => opt(url({ sb: x.id }), `${pic(x)}${esc(x.name)}`, says.slice(0, 2).map(t => `${esc(t)}.`).join(' ') || 'Nessun legame particolare con quello che hai scelto.')).join('')}</div>`); }
    const todo = SUBKINDS.filter(k => k !== 'frammento' || caps).filter(k => have.filter(h => h.kind === k).length < Math.min(MAX[k], all.filter(p => p.kind === k && p.subs.includes(sub.id)).length)), now = todo.includes(kind.replace('tutte-', '')) ? kind.replace('tutte-', '') : todo[0], change = `<a href="${esc(url({ sb: '', p: have.filter(p => !p.subs).map(p => p.id).join('.') }))}">Cambio sottoclasse</a>`;
    if (!now) return ghost(`<p>${esc(sub.name)} è pronta. Ora, e solo ora, le armature: le statistiche dipendono da quello che hai scelto.</p>${acts(next('Avanti: le armature'), change)}`);
    const l = list.filter(p => p.kind === now).map(worth).sort((a, b) => b.s - a.s || a.p.name.localeCompare(b.p.name)), n = have.filter(h => h.kind === now).length, wake = (p) => { const w = wakes(wants, have, p); return w && (w.need.name || sub.prism) ? `<span class="bn-y"><b>Con i tuoi pezzi</b> Fa lavorare ${esc(exo.name)}, che vuole ${esc(w.need.say)}.</span>` : ''; }, small = (w) => wake(w.p) + why4(w.p) || `<span class="bn-y">Nessun legame con quello che hai. ${esc(clip(clean(w.p.text), 150))}</span>`;
    // "Completa tu": un pezzo alla volta, così ognuno tiene conto di quelli appena messi.
    const fill = () => { const got = [...have], left = () => got.filter(h => h.kind === 'natura').reduce((x, p) => x + (p.cap || 0), 0); for (const k of SUBKINDS) for (;;) { const max = k === 'frammento' ? Math.min(6, left()) : MAX[k]; if (got.filter(h => h.kind === k).length >= max) break; const live = covered(got).vivo.length; const c = all.filter(p => p.kind === k && p.subs.includes(sub.id) && !got.includes(p)).map(p => ({ p, s: got.reduce((x, h) => x + links(h, p).reduce((y, z) => y + z.weight, 0), 0) + (!live && covered([p]).vivo.length ? 8 : 0) + (p.cap || 0) * 2 + (wakes(wants, got, p)?.weight || 0) })).sort((a, b) => b.s - a.s)[0]; if (!c) break; got.push(c.p); } return got.map(p => p.id).join('.'); };
    const title = { super: 'Quale super?', natura: `Quale natura?${n ? ' Ne manca una.' : ' Ne servono due: decidono anche quanti frammenti porti.'}`, frammento: `Quale frammento? Ne hai ${n} su ${MAX.frammento}.`, granata: 'Quale granata?', melee: 'Quale corpo a corpo?', classe: 'Quale abilità di classe?' }[now];
    return (n || have.some(p => p.subs) ? '' : me(`${sub.name}.`)) + ghost(`<p>${title}</p><div class="bn-opts">${(kind.startsWith('tutte-') ? l : page(l, 4)).map(w => card(w.p, small(w))).join('')}</div>${acts(!kind.startsWith('tutte-') && l.length > 4 && more, !kind.startsWith('tutte-') && l.length > 4 && `<a href="${esc(url({ k: `tutte-${now}` }))}">Vederli tutti</a>`, `<a href="${esc(url({ p: fill() }))}">Completa tu il resto</a>`, change)}${reach > 2 ? acts(next('Va bene così, avanti: le armature')) : ''}`);
  };
    // Il confronto: solo i pezzi da parte, uno accanto all'altro, a scelte chiuse.
  if (params.get('v') && kept.length) {
    const gun = have.find(h => h.kind === 'arma') || null;
    await Promise.all(kept.filter(p => p.exotic && !SAID.has(p.id)).map(p => ctx.api(`def/${ctx.ITEM_TBL}/${p.id}`).then(d => { const l = d.item.sockets.flatMap(c => c.sockets).flatMap(s => s.plugs), names = cat.effects.get(p.id) || []; SAID.set(p.id, [...(d.item.clarity || []), ...[...new Map(l.filter(x => names.includes(x.name)).map(x => [x.hash, x])).values()].flatMap(x => x.clarity || [])]); }).catch(() => {})));
    if (ctx.stale()) return;
    const rows = kept.map(p => ({ p, g: forGun(p, p.kind === 'arma' ? p : gun), d: describe(p), n: numbers(p.clarity || SAID.get(p.id)), ties: [...new Set(have.flatMap(h => links(h, p).map(l => l.say)))], no: why(p), does: Object.entries(covered([p])).filter(([, l]) => l.length).map(([k]) => k) })).sort((a, b) => b.g.score - a.g.score);
    const best = rows.filter(r => r.g.score === rows[0].g.score), list = (l) => l.length ? `<ul class="bn-why">${l.map(x => `<li class="${x.off ? 'no' : x.more ? 'si' : ''}">${esc(x.label)}${x.off ? `: ${esc(x.off)}` : ''}</li>`).join('')}</ul>` : '<span class="bn-dim">Niente</span>';
    const tr = (name, f) => `<tr><th scope="row">${name}</th>${rows.map(r => `<td>${f(r)}</td>`).join('')}</tr>`, what = gun ? `a ${gun.name}` : 'alle armi', NEED = { vivo: 'Ti tiene in vita', danni: 'Aumenta i danni', gruppi: 'Ripulisce i gruppi' };
    const verdict = rows.length < 2 ? 'Metti da parte almeno due pezzi per confrontarli.' : !rows[0].g.score ? `Nessuno di questi aiuta direttamente ${what === 'alle armi' ? 'le armi' : gun.name}: sceglili per altro.` : best.length > 1 ? `${best.map(r => r.p.name).join(' e ')} danno ${what} lo stesso numero di effetti: guarda quali ti servono.` : `${rows[0].p.name} è quello che dà più effetti utili ${what}.`;
    $app.innerHTML = `<div class="bn"><p class="bn-back"><a href="${esc(url({}))}">← Riapri le scelte</a></p><h1>Confronto tra i pezzi da parte</h1>
      <p class="bn-sub">${CLASS[cls]}${have.length ? ` · nella build: ${esc(have.map(h => h.name).join(', '))}` : ''}</p><p class="bn-verdict">${esc(verdict)} ${rows[0].g.score ? 'Conto quanti effetti danno, non quanto sono forti.' : ''}</p>
      <div class="bn-scroll"><table class="bn-t bn-vs"><thead><tr><th scope="col"></th>${rows.map(r => `<th scope="col">${pic(r.p)}<b>${esc(r.p.name)}</b><small>${KIND[r.p.kind]}${r.p.exotic && profile ? r.p.owned ? ' · la hai' : ' · ti manca' : ''}</small></th>`).join('')}</tr></thead><tbody>
      ${tr(`Buff ${esc(gun ? `a ${gun.name}` : 'alle armi')}`, r => `${r.g.made ? `<ul class="bn-why"><li class="si">Funziona proprio con ${esc(gun.name)}</li>${r.g.part ? `<li class="no">Ma ${esc(r.g.part)}</li>` : ''}</ul>` : ''}${r.g.buffs.length || !r.g.made ? list(r.g.buffs) : ''}`)}${tr('Debuff al bersaglio', r => list(r.g.debuffs))}
      ${tr('Numeri <small>testo di <a href="https://d2clarity.com" target="_blank" rel="noopener">Clarity</a>, dalla community</small>', r => r.n.length ? r.n.map(x => `<p lang="en">${esc(x)}</p>`).join('') : '<span class="bn-dim">Nessun numero sui danni</span>')}
      ${tr('Inoltre', r => r.does.length ? r.does.map(k => NEED[k]).join('<br>') : '<span class="bn-dim">Niente</span>')}${tr('Legami con la build', r => r.ties.length ? `<ul class="bn-why">${r.ties.slice(0, 5).map(x => `<li class="si">${esc(x)}</li>`).join('')}</ul>` : '<span class="bn-dim">Nessuno nei testi</span>')}
      ${used.n && rows.some(r => r.p.kind === 'arma') ? tr('Quanto si usa <small>resoconti pubblici di Bungie</small>', r => r.p.kind !== 'arma' ? '<span class="bn-dim">Non lo so per questo pezzo</span>' : strong(r.p) ? `<span class="si">${esc(liked(r.p))}</span>` : '<span class="bn-dim">Poco, in incursioni e segrete</span>') : ''}
      ${rows.some(r => r.p.perks) ? tr('La tua copia', r => r.p.perks ? `Potere ${r.p.power}${r.p.tier ? `, grado ${r.p.tier}` : ''}<br><span class="bn-dim">${esc(r.p.perks.join(', '))}</span>` : '<span class="bn-dim">Esotica o armatura</span>') : ''}
      ${tr('Che cosa fa', r => `<span class="bn-text">${esc(r.p.text)}</span>`)}
      ${tr('Scegli', r => `${r.no ? `<span class="no">Non entra: ${esc(r.no)}</span>` : `<a class="bn-pickit" href="${esc(url({ p: [...ids, r.p.id].join('.'), m: aside.filter(h => h !== r.p.id).join('.') }))}">Mettilo nella build</a>`}<br><a class="bn-pickit" href="${esc(url({ v: 1, m: aside.filter(h => h !== r.p.id).join('.') }))}">Scarta</a>`)}</tbody></table></div></div>`;
    return;
  }

  const U = { whyHtml, elIcon, img, esc, opt, url, ghost, me, pic, kind, turn, boss, out: finalLink() };
  function finalLink() {
    const q = new URLSearchParams({ c: cls }), put = (k, v) => { if (v) q.set(k, v); }, sel = !sub ? [] : sub.sockets.map(x => { const l = plugs.map(p => p.hashBy[sub.id]).filter(h => x.hashes.has(h)).slice(0, x.count); return [x.k, l.length ? l : x.initial ? [x.initial] : []]; }).filter(([, l]) => l.length), exw = myGuns.find(g => g.exotic);
    const G = goalIn(B), sets = new Map((P('gb') || '').split(',').filter(Boolean).map(x => x.split(':')).map(([h, n]) => [h, Number(n)])); if (!sets.size) for (const b of setsOn(B, wear)) sets.set(b.h, Math.max(sets.get(b.h) || 0, b.n)); // l'obiettivo va con la build: su quello il sito ti avvisa
    put('t', G.t.join('.')); put('o', G.order); put('b', [...sets].slice(0, 2).map(x => x.join(':')).join(',')); put('u', B.st || 'i'); put('q', act ? needs : ''); put('s', sub?.id); put('p', sel.map(([k, l]) => `${k}:${l.join('.')}`).join(',')); put('x', exo?.id); put('w', exw?.id); put('g', myGuns.filter(g => !g.exotic).map(g => `${g.hash}:${g.perkIds.join('.')}`).join(','));
    put('d', SLOT5.some(s => B.mods[s].length) ? SLOT5.map(s => B.mods[s].map(m => m.hash).join('.')).join('-') : ''); put('z', relic?.id); put('r', B.art.map(p => p.hash).join('.')); put('at', state.at);
    const copy = exw && mineAll.filter(it => it.name === exw.name && it.instanceId).sort((a, b) => (b.power || 0) - (a.power || 0))[0]; put('a', [copy?.instanceId, ...myGuns.filter(g => !g.exotic).map(g => g.id), ...wear.map(p => p.instanceId)].filter(Boolean).join('.')); put('m', B.sm.join('.')); put('k', state.tn);
    return `#/b?${q}`;
  }
  const after = { armature: wear.length === 5 || (!profile && B.st) ? 'Avanti: le mod' : '', mod: 'Avanti: il manufatto', manuf: 'Avanti: controlliamo tutto' }[stage] || '';
  const ask = { cuore: heart, armi: gunStage, sotto: subStage, armature: () => armorStage(B, U), mod: () => modStage(B, U), manuf: () => artStage(B, U), fine: () => endStage(B, U) }[stage]() + (after && !kind ? `<p class="bn-acts">${next(after)}</p>` : '');
  const bar = `<nav class="bn-steps" aria-label="Tappe della build">${STAGES.map(([k, n], i) => i > reach || i > step + 1 && i > maxDone() ? `<span>${n}</span>` : `<a href="${esc(url({ s: k }))}" ${i === step ? 'aria-current="step"' : ''}>${n}</a>`).join('')}</nav>`;
  function maxDone() { return state.r ? 6 : SLOT5.some(s => B.mods[s].length) ? 5 : wear.length === 5 ? 4 : sub ? 3 : myGuns.length > 1 ? 2 : 1; }
  const drop = (p) => { const rest = have.filter(h => h !== p), room = rest.filter(h => h.kind === 'natura').reduce((n, h) => n + (h.cap || 0), 0); let f = 0; return rest.filter(h => h.kind !== 'frammento' || ++f <= room).map(h => h.id).join('.'); }; // togliere una natura toglie anche i posti dei suoi frammenti
  // Il motivo resta accanto al pezzo per tutta la build: chi arriva alle mod non deve ricordarsi perché ha scelto la super.
  const row = (p) => `<li>${pic(p)}<span><b>${esc(p.name)}</b><small>${kindName(p)}</small><details class="bn-recall"><summary>${esc(shortWhy(p, have) || (strong(p) ? 'Forte da sola, in tanti la usano' : have.length < 2 ? 'Il pezzo da cui parti' : 'Scelta tua: nei testi non si lega al resto'))}</summary>${whyHtml(p, have.filter(h => h !== p), esc) || (strong(p) ? `<span class="bn-y">${esc(liked(p))}.</span>` : '<span class="bn-y">Va bene se ti piace usarlo. Se cerchi un posto da migliorare, parti da qui.</span>')}</details><a class="bn-lock" data-stay href="${esc(url({ s: stage, f: (locked.has(p.id) ? [...locked].filter(h => h !== p.id) : [...locked, p.id]).join('.') }))}" aria-pressed="${locked.has(p.id)}">${locked.has(p.id) ? 'Non si tocca ✓' : 'Non toccarlo'}</a></span><a href="${esc(url({ p: drop(p), ...(p.exotic && p.kind === 'armatura' ? { a: '', sm: '', tn: '' } : {}) }))}" aria-label="Togli ${esc(p.name)}">Togli</a></li>`;
  const mineRows = [...have].sort((a, b) => !!a.subs - !!b.subs).map(row).join('');
  $app.innerHTML = `<div class="bn bn-chat"><div class="bn-talk"><p class="bn-back"><a href="#/b-nuovo">← Ricomincia</a></p><h1>Build ${hero ? `ispirata a ${esc(hero.name)}` : act ? `per ${esc(place)}` : `attorno a ${esc(have[0]?.name || '…')}`}</h1>${bar}${have.length ? `<details class="bn-memo"><summary>I tuoi ${have.length} pezzi e perché li hai scelti</summary><ul>${mineRows}</ul></details>` : ''}${talk}${ask}</div>
    <aside class="bn-side"><h2>La build finora</h2><p class="bn-dim">${CLASS[cls]}${sub ? ` · ${esc(sub.name)}` : ''}</p><ul class="bn-mine">${mineRows}</ul>${wear.length ? `<p class="bn-dim">Armature scelte: ${wear.length}</p>` : ''}${SLOT5.some(s => B.mods[s].length) ? `<p class="bn-dim">Mod: ${SLOT5.reduce((n, s) => n + B.mods[s].length, 0)}</p>` : ''}${relic ? `<p class="bn-dim">Manufatto: ${esc(relic.name)}</p>` : ''}${design()}
      ${step < 3 ? `<h2>Da parte</h2>${kept.length ? `<ul>${kept.map(p => `<li>${pic(p)}<span><b>${esc(p.name)}</b><small>${kindName(p)}</small></span><a data-stay href="${esc(url({ ...view, m: aside.filter(h => h !== p.id).join('.') }))}" aria-label="Togli ${esc(p.name)} dai pezzi da parte">Togli</a></li>`).join('')}</ul>${kept.length > 1 ? `<a class="bn-go" href="${esc(url({ v: 1 }))}">Confronta questi ${kept.length}</a>` : '<p class="bn-dim">Mettine un altro per confrontarli.</p>'}` : '<p class="bn-dim">Qui tieni i pezzi che ti piacciono, da confrontare dopo.</p>'}` : ''}</aside><div class="bn-tip" role="tooltip" hidden></div>${step < 3 && kept.length > 1 ? `<a class="bn-bar" href="${esc(url({ v: 1 }))}">Confronta i ${kept.length} pezzi da parte</a>` : ''}</div>`;
  // Passando sopra un pezzo della lista compare il suo perché, accanto; con il tocco o la tastiera si apre la riga.
  const tip = $app.querySelector('.bn-tip'), side = $app.querySelector('.bn-side');
  if (window.matchMedia('(hover: hover)').matches) for (const li of $app.querySelectorAll('.bn-mine li')) {
    li.onmouseenter = () => { const d = li.querySelector('.bn-recall'); if (d.open) return; const box = side.getBoundingClientRect(), y = li.getBoundingClientRect().top;
      tip.innerHTML = `<b>${esc(li.querySelector('b').textContent)}</b><p class="si">${d.querySelector('summary').innerHTML}</p>${d.innerHTML.replace(/^<summary>[^]*?<\/summary>/, '')}`; tip.hidden = false;
      tip.style.left = `${Math.max(12, box.left - tip.offsetWidth - 10)}px`; tip.style.top = `${Math.max(12, Math.min(y, window.innerHeight - tip.offsetHeight - 12))}px`; };
    li.onmouseleave = () => { tip.hidden = true; };
  }
  $app.querySelectorAll('[data-stay]').forEach(a => { a.onclick = () => { stayAt = window.scrollY; }; });
  if (stayAt != null) { window.scrollTo(0, stayAt); stayAt = null; } else if (step < 3 && (have.length > 1 || topic || kind)) [...$app.querySelectorAll('.bn-talk > .bn-msg')].at(-1)?.scrollIntoView({ block: 'start' });
}

/** Le tue armi leggendarie come pezzi: il testo è quello dei perk di ogni copia. */
const gunMemo = new WeakMap();
async function ownedGuns(profile, items, ctx) {
  if (gunMemo.has(profile)) return gunMemo.get(profile);
  const l = items.filter(it => it.itemType === 3 && it.instanceId && it.tierType !== 6 && SLOTS[it.slot]), many = async (path, list, size) => { const out = {}, jobs = []; for (let i = 0; i < list.length; i += size) jobs.push(ctx.api(`${path}?ids=${list.slice(i, i + size).join(',')}`)); for (const r of await Promise.all(jobs)) Object.assign(out, r); return out; };
  const perks = [...new Set(l.flatMap(it => (it.perks || []).map(p => String(p.hash))))], [info, texts, kw] = await Promise.all([many('weapon-info', [...new Set(l.map(it => it.hash))], 200), many('perk-info', perks, 200), many('kwfor', perks, 80)]);
  const top = Math.max(0, ...l.map(it => it.power || 0));
  const out = l.map(it => { const p = (it.perks || []).map(x => ({ ...x, hash: String(x.hash) })), by = new Map(); for (const x of p) for (const k of kw[x.hash] || []) { by.set(k.id, by.has(k.id) ? mergeKws([by.get(k.id), k])[0] : k); }
    return { ...piece({ id: it.instanceId, hash: String(it.hash), kind: 'arma', name: it.name, icon: it.icon, slot: it.slot, type: it.type, ...info[it.hash], exotic: false, text: p.map(x => texts[x.hash]?.text).filter(Boolean).join('\n') }, [...by.values()]), grade: it.grade?.g, tier: it.gearTier || 0, power: it.power || 0, top, traits: p.filter(x => ['frames', 'intrinsics', 'origins'].includes(x.cat) && texts[x.hash]?.text).map(x => ({ name: x.name, text: texts[x.hash].text })), perks: p.map(x => x.name).filter(Boolean), perkIds: p.map(x => x.hash) }; });
  gunMemo.set(profile, out); return out;
}
