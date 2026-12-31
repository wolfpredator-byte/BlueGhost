// La Partitura (#/partitura): un Builder con una meccanica sua. Scegli lo scontro e trovi già tre stesure complete; le leggi a colonne
// (i momenti) e a righe (i pezzi), zittisci un pezzo per vedere che cosa cade, fermi quelli che ami e fai riscrivere il resto attorno.
import { momentsOf, compose, play, swaps, swap, fill, bonds, pickArtifact, list, GUNS, KIT, LOW, HIGH } from './partitura-engine.js';
import { gather } from './partitura-data.js';
import { dimCode, readShared, rebuild, distance, measure, bare, losses } from './partitura-copia.js';
import { goals, suggestMods, SOURCE } from './build-rules.js';
import { clean, clip } from './build-why.js';

const CLASS = ['Titano', 'Cacciatore', 'Stregone'], STAT = ['Armi', 'Salute', 'Classe', 'Granata', 'Super', 'Corpo a corpo'], AMMO = { 1: 'primarie', 2: 'speciali', 3: 'pesanti' };
const SLOTS = ['helmet', 'arms', 'chest', 'legs', 'classItem'], PIECE = { helmet: 'Casco', arms: 'Guanti', chest: 'Corazza', legs: 'Gambali', classItem: 'Oggetto di classe' };
const ROLE = { exotic: 'Armatura esotica', kinetic: 'Arma cinetica', energy: 'Arma energetica', power: 'Arma pesante', super: 'Super', melee: 'Corpo a corpo', grenade: 'Granata', class: 'Abilità di classe', aspects: 'Aspetto', fragments: 'Frammento' };
const STYLES = [['', 'Nessuna preferenza'], ['armi', 'Con le armi'], ['granate', 'Con le granate'], ['corpo', 'Corpo a corpo'], ['super', 'Con la super']];
const STAR = '<svg class="pt-n big" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1C13.6 9 15 10.4 23 12 15 13.6 13.6 15 12 23 10.4 15 9 13.6 1 12 9 10.4 10.4 9 12 1Z"/></svg>';
const SQUARE = '<svg class="pt-n" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l9 9-9 9-9-9Z"/></svg>';
const LOCK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10V8a5 5 0 0 1 10 0v2h2v10H5V10Zm2 0h6V8a3 3 0 0 0-6 0Z"/></svg>';
const cache = new Map(); // i dati di una classe restano finché resta lo stesso profilo

export async function viewPartitura(params, ctx) {
  const { $app, api, esc, img } = ctx;
  $app.innerHTML = '<div class="loading">Preparo lo spartito…</div>';
  const [profile, briefs, usage] = await Promise.all([ctx.profileOrNull(), api('brief'), api('usage').catch(() => ({ guns: {} }))]);
  if (ctx.stale()) return;
  let kept = ''; try { kept = localStorage.getItem('bg-char') || ''; } catch { /* vale il più recente */ }
  const char = profile && (profile.characters.find(c => c.id === kept) || [...profile.characters].sort((a, b) => (b.lastPlayed || '').localeCompare(a.lastPlayed || ''))[0]);
  const asked = params.get('c');
  const S = { cls: ['0', '1', '2'].includes(asked) ? Number(asked) : char?.classType ?? 1, act: params.get('at') || briefs[0]?.list[0]?.hash || 'leggere', lvl: params.get('lv') || '', style: STYLES.some(s => s[0] === params.get('st')) ? params.get('st') : '', team: params.get('sq') === '1',
    data: null, brief: null, moments: [], takes: [], n: 0, b: null, mute: new Set(), locks: {}, sel: null, more: false, armor: null,
    pick: false, copy: null, creators: null, all: false, video: false, err: '', busy: false }; // pick: elenco dei creator aperto; copy: la build copiata
  const ids = (params.get('k') || '').split('.').filter(Boolean);

  const flat = (locks) => Object.values(locks).flat().filter(Boolean);
  const isLocked = (p) => !!p && flat(S.locks).includes(p);
  const engine = () => ({ moments: S.moments, style: S.style, solo: !S.team && S.act !== 'leggere' });
  const level = () => S.brief?.levels.find(l => l.hash === S.lvl) || S.brief?.levels[0];
  /** Il volume di ogni momento. Copiando una build si misura alla pari: DIM non dice i perk del creator, quindi non contano nemmeno i tuoi. */
  const hear = (b, mute) => { const r = play(b, engine(), mute); return S.copy ? { ...r, by: measure(b, engine(), mute).by } : r; };
  const word = (v) => v < LOW ? 'scoperto' : v < HIGH ? 'regge' : 'saldo';

  async function loadData() {
    const key = `${S.cls}`; let hit = cache.get(key);
    if (!hit || hit.profile !== profile) { hit = { profile, data: gather(api, S.cls, profile, usage.guns) }; cache.set(key, hit); hit.data.catch(() => cache.delete(key)); }
    S.data = await hit.data;
  }
  async function loadFight() {
    S.brief = S.act === 'leggere' ? null : await api(`brief/${S.act}`).catch(() => null);
    if (S.brief) S.lvl = level().hash;
    S.moments = momentsOf({ champions: level()?.champions || [], solo: !S.team, light: S.act === 'leggere' });
  }
  function write() {
    if (S.copy) return recopy();
    S.takes = compose(S.data, engine(), S.locks); S.n = 0; S.b = S.takes[0]?.b || null; S.mute.clear(); S.sel = null; S.more = false;
    save(); armory();
  }
  function save() {
    const q = new URLSearchParams({ c: S.cls, at: S.act }); if (S.lvl) q.set('lv', S.lvl); if (S.style) q.set('st', S.style); if (S.team) q.set('sq', '1');
    const l = [S.locks.sub?.id, ...flat({ ...S.locks, sub: null }).map(p => p.id)].filter(Boolean); if (l.length) q.set('k', l.join('.'));
    if (S.copy) q.set('dim', S.copy.code); else if (S.pick) q.set('dim', '-');
    history.replaceState(null, '', `#/partitura?${q}`);
  }
  /** I pezzi fermi scritti nell'indirizzo. */
  function readLocks() {
    const { subs, exotics, guns } = S.data; S.locks = {};
    for (const id of ids) {
      const g = guns.find(x => x.id === id), x = exotics.find(e => e.id === id), s = subs.find(u => u.id === id);
      if (g) S.locks[g.slot] = g; else if (x) S.locks.exotic = x; else if (s) S.locks.sub = s;
      else for (const u of S.locks.sub ? [S.locks.sub] : subs) {
        const k = KIT.find(t => u[t].some(p => p.id === id)); if (k) { S.locks[k] = u[k].find(p => p.id === id); break; }
        const l = ['aspects', 'fragments'].find(t => u[t].some(p => p.id === id)); if (l) { (S.locks[l] ||= []).push(u[l].find(p => p.id === id)); break; }
      }
    }
  }

  // ---------- copiare una build vista ----------
  const loadCreators = async () => { S.creators ||= await api('creators').catch(() => ({ fresh: [], week: [] })); };
  const leave = () => { S.copy = null; S.pick = false; S.video = false; S.err = ''; S.locks = {}; };
  async function openCopy(code) {
    const [d] = await Promise.all([api(`dim/${code}`), loadCreators()]);
    if (![0, 1, 2].includes(d.cls) || !d.subclass) throw new Error('Questa build non dice la sottoclasse: non posso ricostruirla.');
    const was = S.cls; S.cls = d.cls;
    try { await loadData(); const orig = readShared(d, S.data); if (!orig) throw new Error('Non riconosco la sottoclasse di questa build.');
      const meta = [...S.creators.fresh, ...S.creators.week].find(x => x.dim === code), src = {};
      S.copy = { code, d, orig, meta, src }; S.pick = false; S.video = false; S.locks = {}; S.err = '';
      // Dove si trovano i pezzi che mancano.
      const lack = ['exotic', ...GUNS].map(s => orig[s]).filter(p => p && ![...S.data.guns, ...S.data.exotics].some(x => x.name === p.name));
      await Promise.all(lack.map(async p => { src[p.hash] = (await api(`def/DestinyInventoryItemDefinition/${p.hash}`).catch(() => null))?.item?.collectible?.source || ''; }));
    } catch (e) { S.cls = was; await loadData(); throw e; }
  }
  /** La tua versione da capo, con sopra i cambi che hai già fermato. */
  function recopy() {
    let b = rebuild(S.copy.orig, S.data, engine()).b; S.copy.start = b;
    for (const s of ['exotic', ...GUNS, ...KIT]) if (S.locks[s] && S.locks[s] !== b[s]) b = swap(b, s, 0, S.locks[s], engine(), S.data);
    for (const s of ['aspects', 'fragments']) for (const p of S.locks[s] || []) if (!b[s].includes(p)) { const i = b[s].findLastIndex(x => !S.locks[s].includes(x)); if (i >= 0) b = swap(b, s, i, p, engine(), S.data); }
    S.b = b; S.takes = [{ b }]; S.n = 0; S.mute.clear(); S.sel = null; S.more = false; save(); armory();
  }
  /** Le mod del link nei pezzi dove vanno: { mods: per pezzo, rest: quelle senza un posto certo }. */
  function sharedMods() {
    const mods = Object.fromEntries(SLOTS.map(s => [s, []])), rest = [], left = [];
    for (const m of S.copy.d.mods) { const fit = SLOTS.filter(s => S.data.base.mods[s]?.some(x => String(x.hash) === m.hash)); if (fit.length === 1 && mods[fit[0]].length < 3) mods[fit[0]].push(S.data.base.mods[fit[0]].find(x => String(x.hash) === m.hash)); else left.push(m); }
    for (const m of left) rest.push(m);
    return { mods, rest };
  }

  // ---------- armature, mod e manufatto: per ultimi, attorno alla build che c'è già ----------
  let ticket = 0;
  function armory() {
    const mine = ++ticket; S.armor = null; if (!S.b) return;
    setTimeout(() => {
      if (mine !== ticket || ctx.stale()) return;
      const b = S.b, use = S.style === 'granate' ? 'g' : S.style === 'corpo' ? 'p' : 'i', goal = goals(use), base = S.data.base, guns = GUNS.map(s => b[s]).filter(Boolean);
      const names = suggestMods({ use, needs: 'om', weapons: guns, cls: S.cls, element: b.super?.el || '' }), mods = {}, used = {};
      // Sette punti di energia per pezzo: gli altri tre restano per la mod da +10.
      for (const s of SLOTS) { mods[s] = []; used[s] = 0; for (const n of names[s] || []) { const m = base.mods[s]?.find(x => x.name.toLowerCase() === n.toLowerCase()); if (m && used[s] + m.cost <= 7 && mods[s].length < 3) { mods[s].push(m); used[s] += m.cost; } } }
      const bonus = ctx.ARMOR_STATS.map(h => (b.fragments || []).reduce((t, f) => t + (f.stats?.[h] || 0), 0));
      const shared = S.copy?.d.mods.length ? sharedMods() : null;
      if (shared) for (const s of SLOTS) { mods[s] = shared.mods[s]; used[s] = Math.min(7, mods[s].reduce((t, m) => t + m.cost, 0)); }
      const theirs = S.copy?.d.artifact, table = theirs && base.artifacts.find(a => String(a.id) === theirs.hash), has = new Set(theirs?.plugs.map(p => p.hash));
      const picks = table ? table.tiers.flatMap(t => t.perks).filter(p => has.has(String(p.hash))).map(p => ({ id: String(p.hash), name: p.name, icon: p.icon, text: p.description })) : [];
      let set = null;
      if (S.data.owned) set = ctx.optimizeArmor(ctx.ownedArmorOf(profile, S.cls), { targets: goal.t, order: [...goal.order].map(Number), bonus, exoticName: b.exotic?.name, spirits: b.exotic?.spirits || [], noExotic: !b.exotic, used, tuning: base.tuning, grown: true });
      S.armor = { goal: goal.t, mods, set: set?.results[0] || null, missing: set?.missing || [], art: picks.length ? { id: table.id, name: table.name, picks, theirs: true } : pickArtifact(base.artifacts, b, engine()), rest: shared?.rest || [], shared: !!shared };
      const el = $app.querySelector('#pt-after'); if (el) el.innerHTML = after();
    }, 30);
  }
  function link() {
    const b = S.b, q = new URLSearchParams({ c: S.cls, s: b.sub.id }), at = b.sub.at;
    q.set('p', [...KIT.map(k => [at[k], b[k]?.id]), [at.move, b.sub.move[0]?.id], ...b.aspects.map((a, i) => [at.aspects[i], a.id]), ...b.fragments.map((f, i) => [at.fragments[i], f.id])].filter(x => x[0] != null && x[1]).map(x => x.join(':')).concat(at.fixed).join(','));
    const guns = GUNS.map(s => b[s]).filter(Boolean), ex = guns.find(g => g.exotic);
    if (b.exotic) q.set('x', b.exotic.hash); if (ex) q.set('w', ex.hash);
    q.set('g', guns.filter(g => g !== ex).map(g => [g.hash, g.perks.map(p => p.hash).filter(Boolean).join('.')].filter(Boolean).join(':')).join(','));
    const A = S.armor;
    if (A) {
      q.set('d', SLOTS.map(s => A.mods[s].map(m => m.hash).join('.')).join('-'));
      if (A.art) { q.set('z', A.art.id); q.set('r', A.art.picks.map(p => p.id).join('.')); }
      if (S.data.owned) q.set('a', [...guns.map(g => g.id), ...(A.set?.pieces || []).map(p => p.instanceId)].join('.'));
    }
    return `#/b?${q}`;
  }

  // ---------- disegno ----------
  const pic = (p, n = 32) => p?.icon ? `<img src="${img(p.icon)}" alt="" width="${n}" height="${n}" loading="lazy">` : '<i class="pt-noimg"></i>';
  const rows = (b) => [['exotic', 0, b.exotic], ...GUNS.map(s => [s, 0, b[s]]), ...KIT.map(s => [s, 0, b[s]]), ...b.aspects.map((p, i) => ['aspects', i, p]), ...b.fragments.map((p, i) => ['fragments', i, p])].filter(r => r[2]);
  const facts = (slot, p) => p.kind === 'arma' ? [p.type, p.element, `munizioni ${AMMO[p.ammo] || ''}`, p.tier ? `grado ${p.tier}` : '', p.power ? `potere ${p.power}` : ''].filter(Boolean).join(', ') : [ROLE[slot], p.stats ? ctx.ARMOR_STATS.map((h, i) => p.stats[h] ? `${p.stats[h] > 0 ? '+' : '−'}${Math.abs(p.stats[h])} ${STAT[i].toLowerCase()}` : '').filter(Boolean).join(', ') : ''].filter(Boolean).join(', ');
  const say = (ms) => ms.map(m => m.name.toLowerCase()).join(', ');

  function controls() {
    const lv = S.brief?.levels || [];
    return `<form class="pt-ask" id="pt-ask">
      <fieldset class="pt-seg"><legend>Classe</legend>${CLASS.map((n, i) => `<label><input type="radio" name="cls" value="${i}" ${i === S.cls ? 'checked' : ''}><span>${n}</span></label>`).join('')}</fieldset>
      <label><span>Scontro</span><select name="act"><option value="leggere" ${S.act === 'leggere' ? 'selected' : ''}>Missioni leggere</option>${briefs.map(g => `<optgroup label="${esc(g.type)}">${g.list.map(a => `<option value="${a.hash}" ${a.hash === S.act ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</optgroup>`).join('')}</select></label>
      ${lv.length > 1 ? `<label><span>Difficoltà</span><select name="lvl">${lv.map(l => `<option value="${l.hash}" ${l.hash === S.lvl ? 'selected' : ''}>${esc(l.label)}</option>`).join('')}</select></label>` : ''}
      <label><span>In quanti</span><select name="team"><option value="">Da solo</option><option value="1" ${S.team ? 'selected' : ''}>In squadra</option></select></label>
      <label><span>Come ti piace giocare</span><select name="style">${STYLES.map(([v, n]) => `<option value="${v}" ${v === S.style ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
    </form>`;
  }
  const mode = () => `<div class="pt-mode" role="group" aria-label="Da dove parti"><button type="button" data-mode="mia" aria-pressed="${!S.pick && !S.copy}">Scritte per te</button><button type="button" data-mode="copia" aria-pressed="${!!(S.pick || S.copy)}">Copia una build vista</button></div>`;
  function picker() {
    const mine = (l) => (l || []).filter(b => b.cls === S.cls), fresh = mine(S.creators?.fresh), week = mine(S.creators?.week), shown = S.all ? week : week.slice(0, 6);
    const row = (b) => `<li><button type="button" data-dim="${esc(b.dim)}"><img src="https://i.ytimg.com/vi/${esc(b.video)}/mqdefault.jpg" alt="" width="128" height="72" loading="lazy"><span><b>${esc(b.title)}</b><small>${esc(b.by)}${b.exo ? `, con ${esc(b.exo)}` : ''}</small></span></button></li>`;
    return `<section class="pt-pick"><h2>Quale build hai visto?</h2><p>La riscrivo con ${S.data.owned ? 'i tuoi pezzi' : 'i pezzi del catalogo'} e ti mostro in quali momenti la tua versione resta indietro.</p>
      <form id="pt-dim"><label for="pt-dim-in">Link DIM, di solito sotto il video</label><div><input id="pt-dim-in" name="dim" type="text" placeholder="https://dim.gg/…" autocomplete="off" spellcheck="false" ${S.err ? 'aria-invalid="true" aria-describedby="pt-dim-err"' : ''}><button class="pt-main" ${S.busy ? 'disabled' : ''}>${S.busy ? 'Leggo la build…' : 'Confronta'}</button></div>${S.err ? `<p class="pt-hole" id="pt-dim-err" role="alert">${esc(S.err)}</p>` : ''}</form>
      ${fresh.length ? `<h3>Appena uscite</h3><ul class="pt-vids">${fresh.map(row).join('')}</ul>` : ''}
      ${week.length ? `<h3>Questa settimana</h3><ul class="pt-vids">${shown.map(row).join('')}</ul>${week.length > shown.length ? `<button type="button" class="pt-alt" data-allvids>Mostra le altre ${week.length - shown.length}</button>` : ''}` : ''}
      ${!fresh.length && !week.length ? '<p>Adesso non ho build di creator per questa classe. Puoi incollare un link DIM.</p>' : ''}</section>`;
  }
  const GAP = .06, ALL = ['exotic', ...GUNS];
  function gaps() { return distance(S.copy.orig, S.b, engine(), S.mute); }
  function versus() {
    const { orig, meta, d, src } = S.copy, g = gaps(), low = g.filter(x => x.gap > GAP).sort((x, y) => y.gap - x.gap), up = g.filter(x => x.gap < -GAP), e = engine();
    const verdict = (s) => { const o = orig[s], p = S.b[s]; if (!o) return 'La build lascia libero questo posto: l\'ho riempito io.'; if (!p) return 'Non hai niente da mettere qui.';
      const care = p.kind !== 'arma' ? '' : `${(p.behind || 0) > 60 ? ` Va potenziata: è a potere ${p.power}.` : ''}${['D', 'F'].includes(p.grade) ? ` I perk della tua copia sono deboli (voto ${p.grade}).` : ''}`;
      if (o.name === p.name) return (p.kind === 'arma' ? 'Hai la stessa arma.' : 'Hai la stessa armatura.') + care;
      const x = bare(p), miss = e.moments.filter(m => (o.notes[m.k]?.v || 0) - (x.notes[m.k]?.v || 0) > .15), owned = [...S.data.guns, ...S.data.exotics].some(q => q.name === o.name);
      return `${owned ? 'Ce l\'hai, ma l\'hai cambiata' : 'Non ce l\'hai'}. ${miss.length ? `Il sostituto dà meno in: ${say(miss)}.` : 'Il sostituto copre gli stessi momenti.'}${(l => l.length ? ` ${miss.length ? 'Inoltre' : 'Però'} ${l.join('; ')}.` : '')(losses(o, p))}${care}`; };
    const asked = ALL.filter(s => orig[s]), same = asked.filter(s => S.b[s]?.name === orig[s].name).length;
    const have = same === asked.length ? 'Hai tutte le armi e l\'armatura esotica di questa build.' : `${same ? `Usi ${same}` : 'Non usi nessuno'} dei suoi ${asked.length} pezzi tra armi e armatura esotica.`;
    const kit = (b) => [...KIT.map(k => b[k]), ...b.aspects, ...b.fragments].filter(Boolean), theirKit = kit(orig), myKit = kit(S.b), gone = theirKit.filter(p => !myKit.includes(p));
    const cell = (p, none) => p ? `${pic(p, 40)}<span><b>${esc(p.name)}</b><small>${esc(p.kind === 'arma' ? [p.type, p.element, `munizioni ${AMMO[p.ammo] || ''}`].join(', ') : 'Armatura esotica')}</small></span>` : `<span><small>${none}</small></span>`;
    const lack = ALL.map(s => orig[s]).filter(p => p && p.hash in src), lost = orig.exotic && S.b.exotic?.name !== orig.exotic.name ? orig.exotic : null;
    const verdictTop = !low.length ? `${same === asked.length ? 'Tiene' : 'Con i sostituti tiene'} il passo in tutti gli ${g.length} momenti.`.replace(/gli (?!8|11)/, 'i ') : `${same === asked.length ? 'Tiene' : 'Con i sostituti tiene'} il passo in ${g.length - low.length} momenti su ${g.length}. Resta indietro in:`;
    return `<section class="pt-vs"><div class="pt-vs-top"><div><h2>${esc(meta?.title || d.name)}</h2><p class="pt-facts">${esc(orig.sub.name)}${meta ? `, di ${esc(meta.by)}` : ''}</p>
        <p class="pt-verdict">${have} ${verdictTop}</p>${low.length ? `<ul class="pt-low">${low.map(x => `<li><button type="button" class="pt-alt" data-moment="${x.m.k}">${esc(x.m.name)}</button></li>`).join('')}</ul>` : ''}
        ${up.length ? `<p>Va meglio della sua in: ${esc(say(up.map(x => x.m)))}.</p>` : ''}
        <div class="pt-acts"><button type="button" class="pt-alt" data-again>Scegli un'altra build</button>${S.b !== S.copy.start ? '<button type="button" class="pt-alt" data-restart>Annulla i miei cambi</button>' : ''}</div></div>
      ${meta ? `<div class="pt-video" id="pt-video">${video()}</div>` : ''}</div>
      <table class="pt-pairs"><thead><tr><th scope="col">${meta ? `Nella build di ${esc(meta.by)}` : 'Nella build copiata'}</th><th scope="col">Nella tua</th><th scope="col">Che cosa cambia</th></tr></thead><tbody>${ALL.filter(s => orig[s] || S.b[s]).map(s => `<tr><td><div>${cell(orig[s], 'Posto libero')}</div></td><td><div>${cell(S.b[s], 'Niente')}</div></td><td>${esc(verdict(s))}</td></tr>`).join('')}</tbody></table>
      <p>${gone.length ? `Nella sottoclasse hai tolto: ${esc(gone.map(p => p.name).join(', '))}.` : 'Abilità, aspetti e frammenti sono gli stessi. Controlla in gioco di averli sbloccati.'}</p>
      ${lost ? `<p><b>La meccanica che perdi senza ${esc(lost.name)}:</b> ${esc(clip(clean(lost.text), 300))}</p>` : ''}
      ${lack.length ? `<details><summary>${lack.length === 1 ? 'Dove trovare il pezzo che manca' : `Dove trovare i ${lack.length} pezzi che mancano`}</summary><ul class="pt-tie">${lack.map(p => `<li><b>${esc(p.name)}</b>: ${esc((src[p.hash] || 'il gioco non indica la fonte').replace(/^Fonte:\s*/i, ''))}</li>`).join('')}</ul></details>` : ''}
      <p class="pt-note">Il link DIM non dice i perk delle armi né le statistiche finali. Per questo confronto le armi alla pari, senza contare i perk di nessuno dei due.</p></section>`;
  }
  const video = () => { const m = S.copy.meta; return S.video ? `<iframe src="https://www.youtube-nocookie.com/embed/${esc(m.video)}?autoplay=1" title="${esc(m.title)}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>` : `<button type="button" data-video aria-label="Guarda il video di ${esc(m.by)}"><img src="https://i.ytimg.com/vi/${esc(m.video)}/hqdefault.jpg" alt=""><span>Guarda il video</span></button>`; };
  function takes() {
    return `<div class="pt-takes" role="group" aria-label="Stesure">${S.takes.map((t, i) => {
      const r = play(t.b, engine()), o = S.moments.map(m => [r.by[m.k], m]).sort((x, y) => y[0] - x[0]), ex = GUNS.map(s => t.b[s]).find(g => g?.exotic);
      return `<button type="button" data-take="${i}" aria-pressed="${i === S.n}">${pic(t.b.exotic || t.b.sub, 44)}<span><b>${esc(t.b.exotic?.name || t.b.sub.name)}</b><small>${esc(t.b.sub.name)}${ex ? `, con ${esc(ex.name)}` : ''}</small><small>Più forte in: ${esc(o[0][1].name.toLowerCase())}. Più debole in: ${esc(o.at(-1)[1].name.toLowerCase())}.</small></span></button>`; }).join('')}</div>`;
  }
  function score() {
    const b = S.b, r = hear(b, S.mute), full = S.mute.size ? hear(b) : r, goal = S.copy ? Object.fromEntries(gaps().map(x => [x.m.k, x])) : null, sel = S.sel, tied = sel?.p ? new Set(bonds(sel.p, b).map(x => x.who)) : new Set();
    const head = S.moments.map(m => { const v = r.by[m.k], drop = full.by[m.k] - v > .04;
      return `<th scope="col" class="${word(v)} ${sel?.m === m.k ? 'on' : ''}"><button type="button" data-moment="${m.k}" aria-pressed="${sel?.m === m.k}"><b>${esc(m.name)}</b><span class="pt-bar"><i style="transform:scaleX(${v.toFixed(3)})"></i>${drop ? `<u style="transform:scaleX(${full.by[m.k].toFixed(3)})"></u>` : ''}${goal ? `<em style="transform:translateX(${(Math.min(.98, goal[m.k].want) * 100).toFixed(1)}%)"></em>` : ''}</span><small>${word(v)}${!drop ? '' : word(full.by[m.k]) === word(v) ? ', ma cala' : ', era ' + word(full.by[m.k])}</small>${goal && goal[m.k].gap > GAP ? '<small class="pt-behind">sotto la sua</small>' : ''}</button></th>`; }).join('');
    const line = ([slot, i, p]) => { const off = r.off.get(p), muted = S.mute.has(p.id), locked = isLocked(p);
      return `<tr class="${slot} ${muted ? 'muted' : ''} ${off ? 'off' : ''} ${sel?.p === p ? 'on' : ''} ${tied.has(p) ? 'tied' : ''}"><th scope="row"><button type="button" class="pt-piece" data-slot="${slot}" data-i="${i}" aria-pressed="${sel?.p === p}">${pic(p)}<span><b>${esc(p.name)}</b><small>${off ? 'Resta muto: ' + esc(off.charAt(0).toLowerCase() + off.slice(1)) : esc(facts(slot, p))}</small></span></button>
        <button type="button" class="pt-lock" data-lock="${slot}" data-i="${i}" aria-pressed="${locked}" title="${locked ? 'Libera' : 'Tieni fermo'}" aria-label="${locked ? 'Libera' : 'Tieni fermo'} ${esc(p.name)}">${LOCK}</button></th>
        ${S.moments.map(m => { const v = off || muted ? 0 : p.notes[m.k]?.v || 0; return `<td class="${word(r.by[m.k])} ${sel?.m === m.k ? 'on' : ''}">${v >= .5 ? STAR : v >= .18 ? SQUARE : ''}${v >= .18 ? `<span class="pt-sr">${v >= .5 ? 'nota forte' : 'nota di appoggio'}</span>` : ''}</td>`; }).join('')}</tr>`; };
    return `<div class="pt-sheet"><table><caption class="pt-sr">Righe: i pezzi della build. Colonne: i momenti dello scontro.</caption><thead><tr><th scope="col" class="pt-sub"><button type="button" data-sub aria-pressed="${!!sel?.sub}">${pic(b.sub, 40)}<span><b>${esc(b.sub.name)}</b><small>${S.locks.sub ? 'Sottoclasse ferma' : 'Cambia sottoclasse'}</small></span></button></th>${head}</tr></thead><tbody>${rows(b).map(line).join('')}</tbody></table></div>
      <p class="pt-key">${STAR} regge il momento ${SQUARE} dà una mano${S.copy ? ' <span class="pt-tick"></span> dove arriva la build copiata' : ''}</p>`;
  }
  const change = (s, i) => `<li><button type="button" data-swap="${i}">${pic(s.p)}<span><b>${esc(s.p.name)}</b><small>${esc(s.p.kind === 'arma' ? facts('', s.p) : ROLE[s.slot])}${s.old && S.sel.m ? `. Al posto di ${esc(s.old.name)}` : ''}</small>
    ${s.off ? `<small class="down">Qui resterebbe muto: ${esc(s.off)}</small>` : `${s.bit ? '<small class="up">Lo rinforza di poco</small>' : ''}${s.up.length ? `<small class="up">Rinforza: ${esc(say(s.up))}</small>` : ''}${s.down.length ? `<small class="down">Toglie a: ${esc(say(s.down))}</small>` : ''}${!s.bit && !s.up.length && !s.down.length ? '<small>Rende quasi uguale</small>' : ''}`}
    ${s.also ? `<small>Una sola arma esotica: cambia anche ${esc(ROLE[s.also].toLowerCase())}, con ${esc(s.build[s.also]?.name || 'nessuna')}</small>` : ''}</span></button></li>`;
  let offers = [];
  function side() {
    const b = S.b, e = engine(), sel = S.sel; offers = [];
    if (!sel) {
      const r = hear(b), weak = S.moments.map(m => [r.by[m.k], m]).sort((x, y) => x[0] - y[0])[0];
      return `<h2>Come si legge</h2><p>Ogni colonna è un momento dello scontro, ogni riga un tuo pezzo. Dove una colonna è vuota, lì la build cede.</p>
        <p>Il punto più debole adesso è <b>${esc(weak[1].name.toLowerCase())}</b>.</p><button type="button" class="pt-main" data-moment="${weak[1].k}">Guarda come rinforzarlo</button>`;
    }
    if (sel.sub) return `<h2>Sottoclasse</h2><p>Scegline una: resta ferma, e il resto si riscrive attorno.${S.copy ? ' Con un\'altra sottoclasse non è più la build copiata: il confronto si chiude.' : ''}</p><ul class="pt-list">${S.data.subs.map((s, i) => `<li><button type="button" data-setsub="${i}" ${s === b.sub ? 'aria-current="true"' : ''}>${pic(s)}<span><b>${esc(s.name)}</b><small>${esc(s.elements.join(', '))}</small></span></button></li>`).join('')}</ul>${S.locks.sub ? '<button type="button" class="pt-alt" data-freesub>Lasciala scegliere allo spartito</button>' : ''}`;
    if (sel.m) {
      const m = S.moments.find(x => x.k === sel.m), r = hear(b, S.mute), gone = S.copy ? gaps().find(x => x.m.k === sel.m) : null, who = list(b).filter(p => !S.mute.has(p.id) && !r.off.has(p) && (p.notes[m.k]?.v || 0) >= .18).sort((x, y) => y.notes[m.k].v - x.notes[m.k].v);
      offers = fill(b, m.k, S.data, e, isLocked);
      return `<h2>${esc(m.name)}</h2><p>${esc(m.ask)}</p>
        ${gone && gone.gap > GAP ? `<p class="pt-hole">Qui la build copiata arriva più in alto${gone.who.length ? `, grazie a ${esc(gone.who.slice(0, 3).map(p => p.name).join(', '))}` : ''}.</p>` : ''}
        ${who.length ? `<ul class="pt-why">${who.slice(0, 6).map(p => `<li>${pic(p, 28)}<span><b>${esc(p.name)}</b>${p.notes[m.k].why.slice(0, 2).map(w => `<small>${esc(clip(w, 190))}</small>`).join('') || '<small>Dà una mano</small>'}</span></li>`).join('')}</ul>` : '<p class="pt-hole">Qui non suona nessuno.</p>'}
        <h3>Per rinforzarlo</h3>${offers.length ? `<ul class="pt-list">${offers.map(change).join('')}</ul>` : `<p>Con ${S.data.owned ? 'quello che possiedi' : 'il catalogo'} e i pezzi fermi, nessun cambio singolo lo migliora in modo netto.</p>`}`;
    }
    const { p, slot, i } = sel, tie = bonds(p, b), here = S.moments.filter(m => (p.notes[m.k]?.v || 0) >= .18), muted = S.mute.has(p.id), all = swaps(b, slot, i, S.data, e);
    offers = all.slice(0, S.more ? 60 : 5);
    return `<h2>${esc(p.name)}</h2><p class="pt-facts">${esc(facts(slot, p))}${p.use && p.kind === 'arma' && usage.guns[p.name] ? `. La usa il ${esc(String(usage.guns[p.name]).replace('.', ','))}% dei giocatori in incursioni e segrete` : ''}</p>
      <div class="pt-acts"><button type="button" class="pt-alt" data-mute aria-pressed="${muted}">${muted ? 'Rimettilo' : 'Zittiscilo per prova'}</button><button type="button" class="pt-alt" data-lock="${slot}" data-i="${i}" aria-pressed="${isLocked(p)}">${isLocked(p) ? 'Libera' : 'Tieni fermo'}</button></div>
      ${here.length ? `<ul class="pt-why">${here.map(m => `<li><span><b>${esc(m.name)}</b>${p.notes[m.k].why.slice(0, 2).map(w => `<small>${esc(clip(w, 190))}</small>`).join('') || '<small>Dà una mano</small>'}</span></li>`).join('')}</ul>` : '<p>Dai testi del gioco non risulta un momento in cui si nota da solo.</p>'}
      ${tie.length ? `<h3>Lavora con</h3><ul class="pt-tie">${tie.slice(0, 5).map(t => `<li><b>${esc(t.who.name)}</b> ${t.what === 'la nomina nel suo effetto' ? 'è l\'abilità che nomina' : t.dir === 'da' ? `gli dà ${esc(t.what)}` : `usa ${esc(t.what)} che crea`}</li>`).join('')}</ul>` : ''}
      ${p.text ? `<details><summary>Il testo del gioco</summary><p>${esc(clean(p.text))}</p></details>` : ''}
      <h3>Al suo posto</h3>${offers.length ? `<ul class="pt-list">${offers.map(change).join('')}</ul>${all.length > offers.length ? `<button type="button" class="pt-alt" data-more>Mostra gli altri ${Math.min(60, all.length) - offers.length}</button>` : ''}` : '<p>Non c\'è altro da mettere qui.</p>'}`;
  }
  function after() {
    const A = S.armor; if (!A) return '<p class="pt-wait">Cerco le armature adatte…</p>';
    const arm = !S.data.owned ? '<p>Accedi con Bungie per vedere quali tue armature arrivano a questi traguardi.</p>'
      : !A.set ? `<p>Con questa esotica non ho un set completo${A.missing.length ? `: manca ${esc(A.missing.map(s => PIECE[s].toLowerCase()).join(', '))}` : ''}.</p>`
      : `<ul class="pt-arm">${A.set.pieces.map(p => `<li>${pic(p, 40)}<span><b>${esc(p.name)}</b><small>${PIECE[p.slot]}${p.set ? `, ${esc(p.set.name)}` : ''}</small></span></li>`).join('')}</ul>`;
    const v = A.set?.final;
    return `<section><h2>Armature e statistiche</h2>${arm}
        <dl class="pt-stats">${STAT.map((n, i) => `<div><dt>${n}</dt><dd><span class="pt-bar"><i style="transform:scaleX(${v ? Math.min(1, v[i] / 200).toFixed(3) : 0})"></i>${A.goal[i] ? `<em style="transform:translateX(${A.goal[i] / 2}%)"></em>` : ''}</span><b>${v ? v[i] : '–'}</b><small>${A.goal[i] ? `traguardo ${A.goal[i]}` : 'nessun traguardo'}</small></dd></div>`).join('')}</dl>
        ${v ? `<p class="pt-note">Conta i frammenti, i pezzi portati al capolavoro${A.set.modList.length ? ` e ${A.set.modList.length} mod da +10` : ''}.</p>` : ''}</section>
      <section><h2>Mod</h2><p>${A.shared ? 'Quelle della build copiata.' : 'Correggono e potenziano la build che c\'è già.'}</p><ul class="pt-mods">${SLOTS.map(s => `<li><b>${PIECE[s]}</b><span>${A.mods[s].map(m => `<span title="${esc(clean(m.description))}">${pic(m, 28)}${esc(m.name)}</span>`).join('') || 'Nessuna'}</span></li>`).join('')}${A.rest.length ? `<li><b>Su qualsiasi pezzo</b><span>${[...new Map(A.rest.map(m => [m.hash, m])).values()].map(m => { const n = A.rest.filter(x => x.hash === m.hash).length; return `<span title="${esc(clean(m.text))}">${pic(m, 28)}${esc(m.name)}${n > 1 ? ` (${n})` : ''}</span>`; }).join('')}</span></li>` : ''}</ul></section>
      ${A.art ? `<section><h2>Manufatto</h2><p><b>${esc(A.art.name)}</b>: ${A.art.theirs ? 'quello della build copiata, con le stesse caratteristiche.' : 'tra tutti è quello con più caratteristiche che questa build accende davvero.'}</p><ul class="pt-mods one">${A.art.picks.map(p => `<li><span><span title="${esc(clean(p.text))}">${pic(p, 28)}${esc(p.name)}</span></span></li>`).join('')}</ul></section>` : ''}
      <section class="pt-go"><h2>Portala con te</h2><p>Nel Builder la rifinisci, la salvi e la equipaggi.</p><a class="pt-main" href="${esc(link())}">Apri nel Builder</a></section>`;
  }
  function draw(focus) {
    const locks = flat(S.locks).length, where = S.act === 'leggere' ? 'missioni leggere' : S.brief?.name || '';
    $app.innerHTML = `<div class="pt"><header class="pt-top"><h1>La Partitura</h1><p>Scegli lo scontro. La build è già scritta: tu ascolta dove stona.</p></header>${mode()}${controls()}
      ${profile?.demo ? '<p class="pt-note">Stai vedendo il profilo di prova: i pezzi sono finti.</p>' : ''}${!S.data.owned ? '<p class="pt-note">Senza accesso uso il catalogo. Con Bungie uso solo i pezzi che possiedi.</p>' : ''}
      ${S.pick ? picker() : !S.b ? `<p class="pt-hole">Con questi pezzi fermi non riesco a scrivere una build per ${esc(where)}.</p><button type="button" class="pt-main" data-free>Libera tutto</button>` : `${S.copy ? `<div id="pt-vs">${versus()}</div>` : takes()}
      ${locks && !S.copy ? `<div class="pt-held"><p>${locks === 1 ? 'Un pezzo fermo' : `${locks} pezzi fermi`}: ${esc(flat(S.locks).map(p => p.name).join(', '))}</p><button type="button" class="pt-main" data-rewrite>Riscrivi il resto attorno</button><button type="button" class="pt-alt" data-free>Libera tutto</button></div>` : ''}
      <div class="pt-desk"><div class="pt-left">${score()}</div><aside class="pt-side" aria-live="polite">${side()}</aside></div><div class="pt-after" id="pt-after">${after()}</div>`}
      <footer class="pt-foot"><p>Le note sono stime per confrontare i pezzi, non danni calcolati. Nascono dai testi del gioco, dai campioni dichiarati per l'attività e dalle regole di <a href="${SOURCE.url}" target="_blank" rel="noopener">${SOURCE.title}</a> di ${SOURCE.author}. Il sito non sa quali aspetti e frammenti hai sbloccato: controllali in gioco.</p></footer></div>`;
    if (focus) $app.querySelector(focus)?.focus({ preventScroll: true });
  }
  /** Ridisegna senza perdere lo scorrimento dello spartito. */
  const redraw = (focus) => {
    // Con il video aperto si aggiorna attorno, così non riparte da capo.
    if (S.copy && S.video && $app.querySelector('#pt-video iframe')) return around(focus);
    const x = $app.querySelector('.pt-sheet')?.scrollLeft || 0; draw(focus); const s = $app.querySelector('.pt-sheet'); if (s) s.scrollLeft = x; };
  function around(focus) {
    const tmp = document.createElement('div'), old = $app.querySelector('.pt-vs'); tmp.innerHTML = versus(); const fresh = tmp.firstElementChild, x = $app.querySelector('.pt-sheet').scrollLeft;
    old.querySelector('.pt-vs-top > div').innerHTML = fresh.querySelector('.pt-vs-top > div').innerHTML;
    while (old.children.length > 1) old.lastElementChild.remove(); for (const el of [...fresh.children].slice(1)) old.append(el);
    $app.querySelector('.pt-left').innerHTML = score(); $app.querySelector('.pt-side').innerHTML = side(); $app.querySelector('#pt-after').innerHTML = after(); $app.querySelector('.pt-sheet').scrollLeft = x;
    if (focus) $app.querySelector(focus)?.focus({ preventScroll: true });
  }
  async function copy(code) {
    const turn = ++asks; S.busy = true; S.err = ''; redraw();
    try { await openCopy(code); } catch (e) { S.err = e.message; }
    S.busy = false; if (ctx.stale() || turn !== asks) return;
    if (S.copy) { recopy(); draw(); scrollTo(0, 0); } else { save(); draw('#pt-dim-in'); }
  }
  const at = (slot, i) => Array.isArray(S.b[slot]) ? S.b[slot][i] : S.b[slot];
  function hold(slot, p, on = true) {
    if (['aspects', 'fragments'].includes(slot)) { const l = (S.locks[slot] || []).filter(x => x !== p); if (on) l.push(p); S.locks[slot] = l.slice(slot === 'aspects' ? -2 : -6); if (!S.locks[slot].length) delete S.locks[slot]; }
    else if (on) S.locks[slot] = p; else delete S.locks[slot];
    // Aspetti e abilità appartengono alla sottoclasse: se sono fermi, lo è anche lei.
    if (on && [...KIT, 'aspects', 'fragments'].includes(slot)) S.locks.sub = S.b.sub;
    save();
  }
  /** Una sola arma esotica ferma: quella scelta adesso. */
  const oneExotic = (slot, p) => { if (p.exotic) for (const s of GUNS) if (s !== slot && S.locks[s]?.exotic) delete S.locks[s]; };

  $app.onclick = (ev) => {
    const t = ev.target.closest('button'); if (!t || !$app.querySelector('.pt')?.contains(t)) return;
    const d = t.dataset;
    if (d.mode) { asks++; S.busy = false; if (d.mode === 'copia') { if (S.pick) return; leave(); S.pick = true; save(); return loadCreators().then(() => { if (!ctx.stale() && S.pick) draw('[data-mode="copia"]'); }); } if (!S.pick && !S.copy) return; leave(); write(); return draw('[data-mode="mia"]'); }
    if ('again' in d) { leave(); S.pick = true; save(); draw('#pt-dim-in'); return scrollTo(0, 0); }
    if ('restart' in d) { S.locks = {}; recopy(); return redraw('[data-again]'); }
    if ('allvids' in d) { S.all = true; return draw('[data-mode="copia"]'); }
    if ('video' in d) { S.video = true; $app.querySelector('#pt-video').innerHTML = video(); return; }
    if (d.dim) return copy(d.dim);
    if (d.take != null) { S.n = Number(d.take); S.b = S.takes[S.n].b; S.mute.clear(); S.sel = null; armory(); return redraw(`[data-take="${S.n}"]`); }
    if (d.moment) { S.sel = S.sel?.m === d.moment && t.closest('thead') ? null : { m: d.moment }; return redraw(`thead [data-moment="${d.moment}"]`); }
    if ('sub' in d) { S.sel = S.sel?.sub ? null : { sub: true }; return redraw('[data-sub]'); }
    if (d.lock) { const i = Number(d.i), p = at(d.lock, i), on = !isLocked(p); hold(d.lock, p, on); if (on) oneExotic(d.lock, p); return redraw(`.pt-lock[data-lock="${d.lock}"][data-i="${i}"]`); }
    if (d.slot) { const i = Number(d.i), p = at(d.slot, i); S.sel = S.sel?.p === p ? null : { p, slot: d.slot, i }; S.more = false; return redraw(`.pt-piece[data-slot="${d.slot}"][data-i="${i}"]`); }
    if ('mute' in d) { const id = S.sel.p.id; S.mute.has(id) ? S.mute.delete(id) : S.mute.add(id); return redraw('[data-mute]'); }
    if ('more' in d) { S.more = true; return redraw(); }
    if (d.swap != null) {
      const s = offers[Number(d.swap)]; if (!s) return;
      if (isLocked(s.old)) hold(s.slot, s.old, false);
      S.b = s.build; S.takes[S.n] = { ...S.takes[S.n], b: S.b }; S.mute.clear(); oneExotic(s.slot, s.p); hold(s.slot, s.p);
      S.sel = S.sel.m ? S.sel : { p: s.p, slot: s.slot, i: s.i }; S.more = false; armory(); return redraw(`.pt-piece[data-slot="${s.slot}"][data-i="${s.i}"]`);
    }
    if (d.setsub != null || 'freesub' in d) { S.copy = null; S.video = false; } // un'altra sottoclasse non è più quella build
    if (d.setsub != null) { const keep = S.locks; S.locks = Object.fromEntries(Object.entries(keep).filter(([k]) => GUNS.includes(k) || k === 'exotic')); S.locks.sub = S.data.subs[Number(d.setsub)]; write(); return redraw('[data-sub]'); }
    if ('freesub' in d) { for (const k of ['sub', ...KIT, 'aspects', 'fragments']) delete S.locks[k]; write(); return redraw('[data-sub]'); }
    if ('rewrite' in d) { write(); return redraw('[data-take="0"]'); }
    if ('free' in d) { S.locks = {}; write(); return redraw('[data-take="0"]'); }
  };
  $app.onchange = async (ev) => {
    const el = ev.target; if (el.form?.id !== 'pt-ask') return;
    const n = el.name, v = el.value;
    if (n === 'cls') { S.cls = Number(v); S.locks = {}; S.all = false; if (S.copy) { leave(); S.pick = true; } }
    if (n === 'act') { S.act = v; S.lvl = ''; S.team = briefs.some(g => g.type === 'Incursioni' && g.list.some(a => a.hash === v)); }
    if (n === 'lvl') S.lvl = v; if (n === 'team') S.team = !!v; if (n === 'style') S.style = v;
    $app.querySelector('.pt')?.setAttribute('aria-busy', 'true');
    const turn = ++asks;
    try { await Promise.all([loadData(), loadFight()]); } catch (e) { if (!ctx.stale()) $app.innerHTML = `<div class="error">${esc(e.message)}</div>`; return; }
    if (ctx.stale() || turn !== asks) return;
    if (S.pick) save(); else write();
    redraw(n === 'cls' ? `[name="cls"][value="${v}"]` : `[name="${n}"]`);
  };
  $app.onsubmit = (ev) => {
    if (!['pt-dim', 'pt-ask'].includes(ev.target.id)) return; ev.preventDefault(); if (ev.target.id === 'pt-ask') return;
    const code = dimCode(ev.target.dim.value); if (code) return copy(code.toLowerCase());
    S.err = 'Non è un link DIM. Deve somigliare a https://dim.gg/fp6lgna'; draw('#pt-dim-in');
  };
  let asks = 0;
  await Promise.all([loadData(), loadFight()]);
  if (ctx.stale()) return;
  const from = params.get('dim');
  if (from) { try { if (from === '-') { S.pick = true; await loadCreators(); } else await openCopy(dimCode(from)); } catch (e) { S.pick = true; S.err = e.message; } if (ctx.stale()) return; }
  readLocks(); if (S.pick) save(); else write(); draw();
}
