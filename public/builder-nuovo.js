// Il nuovo Builder (#/b-nuovo), per ora solo scheletro: tabelle, niente grafica. Parte dal perché ti serve una build.
// Si parla: da un pezzo parte la conversazione (builder-chat.js). Oppure si copia una build vista: il link DIM diventa una build del Builder, poi il motore (build-engine.js) la esamina con le tue armi.
import { hold, sceneOf } from './keyword-marks.js';
import { partsOf, kitOf, stands, effects, prepare, setBonuses, lost, elementName } from './build-engine.js';
import { EXPERTS } from './expert-builds.js';
import { CHARACTERS } from './characters.js';
import { viewChat, starters } from './builder-chat.js';

const SLOT = { kinetic: 'Cinetica', energy: 'Energetica', power: 'Pesante' };
const PIECE = { helmet: 'Casco', arms: 'Guanti', chest: 'Corazza', legs: 'Gambali', classItem: 'Oggetto di classe' };
const EL = [[/arco/, 'arco'], [/solar/, 'solare'], [/vuoto/, 'vuoto'], [/stasi/, 'stasi'], [/telascura/, 'telascura']];
const CLASS = ['Titano', 'Cacciatore', 'Stregone'];
/** Il codice di una build in un link DIM, o il codice scritto da solo. */
export const dimCode = (v = '') => (v.trim().match(/dim\.gg\/([a-z0-9]{5,12})(?:[/?#]|$)/i) || v.trim().match(/^([a-z0-9]{5,12})$/i) || [])[1] || '';

export async function viewNuovo(params, ctx) {
  const { $app, api, esc, img } = ctx, code = dimCode(params.get('dim') || '');
  if (!code && (params.get('p') || params.get('at') || params.get('ch'))) return viewChat(params, ctx);
  if (!code) return home();
  $app.innerHTML = '<div class="loading">Leggo la build…</div>';
  let build; try { build = await api(`dim/${code}`); } catch (e) { return home(e.message); }
  const [data, profile, tubes] = await Promise.all([api(`builder?cls=${build.cls}`), ctx.profileOrNull(), api('creators').catch(() => null)]);
  if (ctx.stale()) return;

  // ---------- quello che possiedi ----------
  const mine = !profile ? [] : [...profile.vault, ...profile.characters.flatMap(c => [...c.weapons, ...c.armor, ...c.carried])];
  const mineGuns = mine.filter(it => it.itemType === 3 && it.instanceId && SLOT[it.slot]), ids = [...new Set(mineGuns.map(it => it.hash))];
  const many = async (path, list, size) => { const out = {}, jobs = []; for (let i = 0; i < list.length; i += size) jobs.push(api(`${path}?ids=${list.slice(i, i + size).join(',')}`)); for (const r of await Promise.all(jobs)) Object.assign(out, r); return out; };
  const perkIds = [...new Set(mineGuns.flatMap(it => (it.perks || []).map(p => String(p.hash))))];
  const fixed = [...(build.subclass?.plugs || []), ...(build.artifact?.plugs || []), ...build.armor.filter(a => a.exotic), ...build.weapons].map(p => p.hash);
  const [info, texts, kw] = await Promise.all([many('weapon-info', ids, 200), many('perk-info', perkIds, 200), many('kwfor', [...new Set([...fixed, ...perkIds])], 80)]);
  if (ctx.stale()) return;
  const effectOf = new Map(data.exoticWeapons.map(e => [e.name, e.effect]));
  const pool = mineGuns.map(it => ({ key: it.instanceId, hash: String(it.hash), name: it.name, icon: it.icon, slot: it.slot, type: it.type, ...info[it.hash], exotic: it.tierType === 6, effect: it.tierType === 6 ? effectOf.get(it.name) || [] : [],
    grade: it.grade?.g, tier: it.gearTier || 0, power: it.power || 0, perks: (it.perks || []).map(p => ({ hash: String(p.hash), name: p.name, icon: p.icon, text: texts[p.hash]?.text || '' })) }));
  const top = Math.max(0, ...pool.map(g => g.power));

  // ---------- il motore ----------
  const subDef = build.subclass && await api(`def/${ctx.ITEM_TBL}/${build.subclass.hash}`).then(d => d.item).catch(() => null);
  if (ctx.stale()) return;
  const types = new Map((subDef?.sockets || []).flatMap(c => c.sockets).flatMap(s => s.plugs || []).map(p => [p.hash, p.type || '']));
  const elementOf = (p) => { const t = (types.get(p.hash) || '').toLowerCase(); return EL.find(([re]) => re.test(t))?.[1] || ''; };
  const scene = sceneOf([...(build.subclass?.plugs || []).map(p => ({ name: p.name, type: types.get(p.hash), kws: kw[p.hash] })), ...build.weapons.map(w => ({ ...w, kws: kw[w.hash] })), ...[...(build.artifact?.plugs || []), ...build.armor.filter(a => a.exotic)].map(p => ({ name: p.name, kws: kw[p.hash] }))]); // che cosa c'è nella build, per le condizioni
  const E = { ...kitOf(build, elementOf), parts: partsOf(build, kw).map(p => hold(p, scene)), kw };
  const theirs = build.weapons.map(w => ({ ...w, key: `o${w.hash}`, perks: [] }));
  // Le tue armi, una per posto: parte la migliore; si cambia dalla tabella (?i=copia.copia).
  const asked = (params.get('i') || '').split('.').filter(Boolean), chosen = {}, options = {};
  for (const w of theirs) options[w.slot] = stands(w, theirs.filter(o => o !== w), pool, E, top);
  for (const w of theirs) { const l = options[w.slot].list; chosen[w.slot] = l.find(x => asked.includes(x.gun.key)) || l[0] || null; }
  const now = theirs.map(w => chosen[w.slot]?.gun).filter(Boolean), off = now.length ? lost(theirs, now, E) : [];
  const armorOf = (a) => mine.filter(it => it.name === a.name).sort((x, y) => (y.power || 0) - (x.power || 0))[0];
  const exo = build.armor.find(a => a.exotic), haveExo = exo && armorOf(exo), expert = [...(tubes?.fresh || []), ...(tubes?.week || []), ...EXPERTS].find(e => e.dim === code);
  const same = theirs.filter(w => chosen[w.slot]?.same).length;

  const table = (head, rows, cls = '') => `<div class="bn-scroll"><table class="bn-t ${cls}"><thead><tr>${head.map(h => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
  const whys = (l, n = 4) => l.length ? `<ul class="bn-why">${l.slice(0, n).map(([t, x]) => `<li class="${t}">${esc(x)}</li>`).join('')}</ul>` : '';
  const pic = (x) => x?.icon ? `<img src="${img(x.icon)}" alt="" width="32" height="32" loading="lazy">` : '';
  const perks = (g) => g.perks.filter(p => p.name).map(p => `<span title="${esc(p.text)}">${esc(p.name)}</span>`).join(', ');
  const verdict = !profile ? 'Accedi per confrontarla con le tue armi: per ora vedi come gira.' : !now.length ? 'Non ho trovato armi tue per questa build.'
    : `${exo ? haveExo ? `Hai ${exo.name}. ` : `Ti manca ${exo.name}: è il centro della build. ` : ''}Armi uguali: ${same} su ${theirs.length}. ${off.length ? `Si ${off.length === 1 ? 'spegne' : 'spengono'}: ${off.map(x => x.name).join(', ')}.` : 'Con le armi scelte non si spegne niente.'}`;

  const gunRow = (w) => { const o = options[w.slot], c = chosen[w.slot], g = c?.gun;
    return `<tr><th scope="row">${SLOT[w.slot] || ''}</th><td>${pic(w)}<b>${esc(w.name)}</b><small>${esc([w.type, elementName(w.element), w.frame].filter(Boolean).join(' · ')).replace(/ · $/, '')}</small></td>
      <td>${o.work.length ? o.work.map(p => `<span title="${esc(p.text)}">${esc(p.name)}</span>`).join(', ') : w.exotic ? 'Il suo effetto esotico' : '<span class="bn-dim">Niente dipende da quest\'arma: si cambia senza perdere altro</span>'}</td>
      <td>${g ? `${pic(g)}<b>${esc(g.name)}</b> ${c.same ? '<i class="ok">uguale</i>' : '<i class="no">al suo posto</i>'}<small>Potere ${g.power}${g.tier ? ` · grado ${g.tier}` : ''}</small><small>${perks(g)}</small>${whys(c.why)}` : '<span class="bn-dim">Nessuna tua arma per questo posto</span>'}</td>
      <td>${o.list.length > 1 ? `<label class="bn-pick"><span>Cambia</span><select data-slot="${w.slot}">${o.list.slice(0, 25).map(x => `<option value="${x.gun.key}" ${x === c ? 'selected' : ''}>${esc(x.gun.name)} · ${x.gun.power}${x.gun.tier ? ` · G${x.gun.tier}` : ''}${x.lost.length ? ` · spegne ${x.lost.length}` : ''}</option>`).join('')}</select></label>` : ''}</td></tr>`; };
  const eff = effects(now.length ? now : theirs, E), prep = prepare(now.length ? now : theirs, E);
  const active = setBonuses(build.armor, data.sets);
  $app.innerHTML = `<div class="bn"><p class="bn-back"><a href="#/b-nuovo">← Ricomincia</a></p>
    <h1>${esc(build.name)}</h1><p class="bn-sub">${CLASS[build.cls] || ''}${build.subclass ? ` · ${esc(build.subclass.name)}` : ''}${expert ? ` · di ${esc(expert.by)}, <a href="https://www.youtube.com/watch?v=${esc(expert.video)}" target="_blank" rel="noopener">apri su YouTube</a>` : ''} · <a href="https://dim.gg/${code}" target="_blank" rel="noopener">apri in DIM</a></p>
    <p class="bn-verdict ${off.length || (exo && profile && !haveExo) ? 'no' : ''}">${esc(verdict)}</p>
    ${expert ? `<h2>Te la spiega ${esc(expert.by)}</h2><div class="bn-video"><iframe src="https://www.youtube-nocookie.com/embed/${esc(expert.video)}" title="${esc(expert.title)}" loading="lazy" referrerpolicy="strict-origin-when-cross-origin" allow="encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe></div>` : ''}
    <h2>Armi</h2>${table(['Posto', 'Nella build', 'Che cosa accende', 'La tua', ''], theirs.map(gunRow), 'guns')}
    <p class="bn-note">Il link DIM dice quali armi usare, ma non con quali perk. Qui i perk sono quelli delle tue copie: se il video ne nomina altri, controllali.</p>
    <h2>Come gira</h2>${eff.length ? table(['Effetto', 'Chi lo crea', 'Chi lo usa'], eff.map(x => `<tr class="${x.from.length ? '' : 'miss'}"><th scope="row">${esc(x.label)}</th><td>${x.from.length ? esc([...new Set(x.from)].join(', ')) : 'Nessuno, con queste armi'}</td><td>${esc([...new Set(x.to)].join(', '))}</td></tr>`)) : '<p class="bn-note">Dai testi non risultano effetti che passano da un pezzo all\'altro.</p>'}
    <h2>Per fare danni</h2>${prep.length ? table(['Quando', 'Pezzo', 'Che cosa dice il gioco'], prep.sort((a, b) => (a.when === 'durante') - (b.when === 'durante')).map(p => `<tr><th scope="row">${p.when === 'durante' ? 'Durante' : 'Prima'}</th><td>${esc(p.name)}</td><td>${esc(p.text)}${p.kill ? '<small>Servono uccisioni: preparalo prima che restino solo i boss.</small>' : ''}</td></tr>`)) : '<p class="bn-note">Nessun pezzo chiede di preparare i danni.</p>'}
    <h2>Armature</h2>${table(['Posto', 'Nella build', 'La tua'], build.armor.map(a => { const m = armorOf(a); return `<tr><th scope="row">${PIECE[a.slot] || ''}</th><td>${pic(a)}<b>${esc(a.name)}</b>${a.exotic ? `<small>Esotica</small>${a.effect.map(e => `<small>${esc(e.text)}</small>`).join('')}` : `<small>${esc(data.sets[a.set]?.name || '')}</small>`}</td><td>${!profile ? '' : m ? `La hai, potere ${m.power || '–'}${m.gearTier ? `, grado ${m.gearTier}` : ''}` : a.exotic ? '<i class="no">Ti manca</i>' : '<span class="bn-dim">Non la hai: conta per le statistiche</span>'}</td></tr>`; }))}
    <p class="bn-note">${active.length ? `Bonus dei set accesi: ${esc(active.map(b => `${b.set}, ${b.n} pezzi: ${b.description}`).join(' · '))}` : 'Nessun bonus di set acceso nella build originale: puoi usare le armature con le statistiche migliori.'}</p>
    <h2>Sottoclasse e manufatto</h2>${table(['Da', 'Pezzo', 'Che cosa fa'], [...(build.subclass?.plugs || []).map(p => [build.subclass.name, p]), ...(build.artifact?.plugs || []).map(p => [build.artifact.name, p])].map(([d, p]) => `<tr><th scope="row">${esc(d)}</th><td>${pic(p)}<b>${esc(p.name)}</b></td><td>${esc(p.text)}</td></tr>`))}
    <h2>Mod</h2><p class="bn-mods">${[...build.mods.reduce((m, x) => m.set(x.name, (m.get(x.name) || 0) + 1), new Map())].map(([n, k]) => `<span>${esc(n)}${k > 1 ? ` ×${k}` : ''}</span>`).join('')}</p>
  </div>`;
  $app.querySelectorAll('[data-slot]').forEach(s => { s.onchange = () => { const q = new URLSearchParams({ dim: code }); q.set('i', theirs.map(w => w.slot === s.dataset.slot ? s.value : chosen[w.slot]?.gun.key).filter(Boolean).join('.')); location.hash = `#/b-nuovo?${q}`; }; });

  // La prima domanda. ?da=armi|armature|video: che cosa hai in testa; &tipo= e &c= restringono. Si sceglie sempre, si scrive solo il link DIM.
  async function home(error = '') {
    const da = error ? 'video' : params.get('da') || '', tipo = params.get('tipo') || '', c = params.get('c'), list = await starters(ctx).catch(() => []), profile = await ctx.profileOrNull(); if (ctx.stale()) return;
    const have = new Set(!profile ? [] : [...profile.vault, ...profile.characters.flatMap(x => [...x.weapons, ...x.armor, ...x.carried])].map(it => it.name));
    const ghost = (html) => `<div class="bn-msg wide"><b class="bn-who">Spettro</b>${html}</div>`, me = (x) => `<div class="bn-msg me"><b class="bn-who">Tu</b><p>${esc(x)}</p></div>`;
    const opt = (href, title, small = '') => `<a class="bn-opt" href="${esc(href)}"><b>${title}</b>${small ? `<small>${small}</small>` : ''}</a>`, opts = (l) => `<div class="bn-opts">${l.join('')}</div>`;
    const from = (x) => `#/b-nuovo?${x.cls >= 0 ? `c=${x.cls}&` : ''}p=${x.id}`, card = (x) => opt(from(x), `<img src="${img(x.icon)}" alt="" width="32" height="32" loading="lazy">${esc(x.name)}`, x.cls < 0 ? esc(x.type) : `${esc(x.type)}, ${CLASS[x.cls]}`);
    const shelf = (l) => { const s = [...l].sort((a, b) => a.name.localeCompare(b.name)), a = s.filter(x => have.has(x.name)), b = s.filter(x => !have.has(x.name)); return profile ? `${a.length ? `<h2>Le hai</h2>${opts(a.map(card))}` : ''}${b.length ? `<h2>Ti mancano</h2>${opts(b.map(card))}` : ''}` : opts(s.map(card)); };
    const guns = list.filter(x => x.cls < 0), armor = list.filter(x => x.cls >= 0), types = [...guns.reduce((m, x) => m.set(x.type, (m.get(x.type) || 0) + 1), new Map())].sort((a, b) => a[0].localeCompare(b[0]));
    const tubes = da === 'video' ? await api('creators').catch(() => ({ fresh: [], week: EXPERTS, until: '' })) : null, turn = Math.max(0, Number(params.get('n')) || 0); if (ctx.stale()) return;
    const tube = (e) => opt(`#/b-nuovo?dim=${e.dim}`, esc(e.title), esc([e.by, CLASS[e.cls], e.exo, e.at && tubes.fresh.includes(e) ? new Date(e.at).toLocaleDateString('it-IT', { day: 'numeric', month: 'long' }) : ''].filter(Boolean).join(', ')));
    const SHOW = 6, pages = tubes ? Math.ceil(tubes.week.length / SHOW) : 1, now = turn % (pages || 1), some = tubes?.week.slice(now * SHOW, now * SHOW + SHOW) || [];
    const places = da === 'attivita' ? await api('brief').catch(() => []) : [], act = da === 'attivita' && /^\d+$/.test(params.get('dove') || '') ? await api(`brief/${params.get('dove')}`).catch(() => null) : null; if (ctx.stale()) return;
    const CH = { 1: 'barriera', 2: 'sovraccarichi', 3: 'inarrestabili' };
    const any = (l) => l[Math.floor(Math.random() * l.length)];
    const first = `<p>Da cosa partiamo?</p>${opts([opt('#/b-nuovo?da=armi', 'Un\'arma esotica', 'Mi va di usare quella'), opt('#/b-nuovo?da=armature', 'Un\'armatura esotica', 'Voglio capire con cosa si lega'), opt('#/b-nuovo?da=attivita', 'Un\'attività', 'Devo affrontare quella'), opt('#/b-nuovo?da=personaggio', 'Un personaggio', 'Voglio giocare come lui o come lei'), opt('#/b-nuovo?da=video', 'Una build che ho visto', 'La porto sulle mie armi')])}`;
    // A sorpresa: solo tra quello che hai, se lo sappiamo.
    const pool = list.filter(x => !have.size || have.has(x.name)), luck = pool.length ? `<p class="bn-acts"><a href="${from(any(pool))}">Sorprendimi</a></p>` : '';
    const body = da === 'armi' ? ghost(first) + me('Un\'arma esotica.') + (types.some(([n]) => n === tipo) ? ghost(`<p>Che tipo di arma?</p>`) + me(tipo) + ghost(`<p>Quale?</p>${shelf(guns.filter(x => x.type === tipo))}<p class="bn-acts"><a href="#/b-nuovo?da=armi">Cambio tipo di arma</a></p>`)
        : ghost(`<p>Che tipo di arma?</p>${opts(types.map(([n, k]) => opt(`#/b-nuovo?da=armi&tipo=${encodeURIComponent(n)}`, esc(n), `${k}${have.size ? `, ne hai ${guns.filter(x => x.type === n && have.has(x.name)).length}` : ''}`)))}`))
      : da === 'armature' ? ghost(first) + me('Un\'armatura esotica.') + (['0', '1', '2'].includes(c) ? ghost('<p>Con chi giochi?</p>') + me(CLASS[c]) + ghost(`<p>Quale?</p>${shelf(armor.filter(x => x.cls === Number(c)))}<p class="bn-acts"><a href="#/b-nuovo?da=armature">Cambio classe</a></p>`)
        : ghost(`<p>Con chi giochi?</p>${opts(CLASS.map((n, i) => opt(`#/b-nuovo?da=armature&c=${i}`, n)))}`))
      : da === 'attivita' ? ghost(first) + me('Un\'attività.') + (act ? me(act.name) + ghost(`<p>A che difficoltà?</p>${opts(act.levels.map(l => opt(`#/b-nuovo?at=${l.hash}`, esc(l.label), esc([l.champions.length ? `Campioni ${l.champions.map(x => CH[x]).join(' e ')}` : 'Nessun campione', l.shields.length ? `scudi ${l.shields.join(', ')}` : ''].filter(Boolean).join('; ')))))}<p class="bn-acts"><a href="#/b-nuovo?da=attivita">Cambio attività</a></p>`)
        : ghost(places.length ? places.map(g => `<h2>${esc(g.type)}</h2>${opts(g.list.map(x => opt(`#/b-nuovo?da=attivita&dove=${x.hash}`, esc(x.name))))}`).join('') : '<p>Non riesco a leggere le attività. Riprova tra poco.</p>'))
      : da === 'personaggio' ? ghost(first) + me('Un personaggio.') + ghost(`<p>A chi ti ispiri? I suoi pezzi restano fermi, il resto lo miglioriamo insieme.</p>${opts(CHARACTERS.map(x => opt(`#/b-nuovo?c=${x.cls}&ch=${x.id}`, esc(x.name), esc([CLASS[x.cls], x.gun, x.armor].filter(Boolean).join(', ')) + (have.size && [x.gun, x.armor].filter(Boolean).some(n => !have.has(n)) ? `<br><span class="no">Ti manca ${esc([x.gun, x.armor].filter(n => n && !have.has(n)).join(' e '))}</span>` : ''))))}`)
      : da === 'video' ? ghost(first) + me('Una build che ho visto.') + ghost(`<p>Scegline una, oppure incolla il link DIM che trovi sotto il video.</p>
          <form class="bn-form"><label for="bn-dim">Link DIM</label><input id="bn-dim" name="say" placeholder="https://dim.gg/…" autocomplete="off" required><button type="submit" class="bn-go">Esamina</button></form><p class="bn-err" role="alert">${esc(error)}</p>
          ${tubes.fresh.length ? `<h2>Appena uscite</h2>${opts(tubes.fresh.slice(0, 6).map(tube))}` : ''}
          <h2>${now ? 'Altre build' : 'Build della settimana'}</h2>${!now && tubes.until ? `<p class="bn-dim">Cambiano ${new Date(tubes.until).toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' })}.</p>` : ''}${opts(some.map(tube))}
          ${pages > 1 ? `<p class="bn-acts"><a href="#/b-nuovo?da=video&n=${now + 1}">Fammene vedere altre</a></p>` : ''}`)
      : ghost(first + luck);
    $app.innerHTML = `<div class="bn"><h1>Costruiamo una build</h1>${body}</div>`;
    const form = $app.querySelector('form');
    if (form) form.onsubmit = (e) => { e.preventDefault(); const code = dimCode(form.say.value); if (code) location.hash = `#/b-nuovo?dim=${code}`; else $app.querySelector('.bn-err').textContent = 'Non è un link DIM: deve iniziare con https://dim.gg/'; };
    if (da) $app.querySelector('.bn > .bn-msg:last-of-type')?.scrollIntoView({ block: 'start' });
  }
}
