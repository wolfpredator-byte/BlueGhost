// Pulizia del deposito (#/me/pulizia): il sito propone cosa scartare, la persona conferma, poi i lucchetti in gioco si mettono e si tolgono da qui.
// In gioco si smonta dal deposito tutto quello che è rimasto senza lucchetto.
import { GRADES, GRADE_LABEL, gradeBadge, gradeWhy } from './roll-grade.js';
import { SAFE, usedByBuilds, rules } from './cleanup-rules.js';

const many = (n, one, more) => `${n} ${n === 1 ? one : more}`;
const STATS = ['Armi', 'Salute', 'Classe', 'Granata', 'Super', 'Corpo a corpo'];
const SLOTS = { helmet: 'Elmi', arms: 'Guanti', chest: 'Corazze', legs: 'Gambali', classItem: 'Oggetti di classe' };
const CLASSES = { 0: 'Titano', 1: 'Cacciatore', 2: 'Stregone' };
const HOW = { beaten: 'superate da un altro pezzo che hai', best: 'tutte tranne la migliore di ogni gruppo', all: 'tutte quelle dei filtri' };
const START = { armi: { from: 'B', by: 'g', el: '', type: '', tier: 0, dup: false, master: true, locked: false, q: '' },
  armature: { how: 'beaten', cls: '', slot: '', tier: 0, below: 0, set: true, model: true, bonus: false, exotic: false, master: true, locked: false, q: '' } };

export function viewCleanup(p, params, { $app, esc, img, first, localBuilds, post, send, defLink, onRefresh }) {
  const items = [
    ...p.vault.map(it => ({ ...it, where: 'Deposito' })),
    ...p.characters.flatMap(c => [...c.weapons, ...c.armor, ...c.carried].map(it => ({ ...it, where: c.className }))),
  ].filter(it => (it.itemType === 3 || (it.itemType === 2 && it.base)) && it.instanceId);
  const byId = new Map(items.map(w => [w.instanceId, w]));
  // Anche le build salvate solo in questo browser proteggono i loro pezzi.
  const local = usedByBuilds(localBuilds, items.map(w => ({ id: w.instanceId, name: w.name })), (h) => items.find(w => String(w.hash) === h)?.name);
  let marks, safe, undo = null, note = '', busy = false, running = false, shown = [];
  const take = (r) => { marks = r.marks; safe = { ...r.safe }; for (const id of local) safe[id] ??= 'build'; };
  take(first);

  // I filtri stanno nell'indirizzo, solo quelli diversi da quelli di partenza.
  let kind = params.get('tipo') === 'armature' ? 'armature' : 'armi';
  const f = { armi: { ...START.armi }, armature: { ...START.armature } };
  for (const [k, v] of Object.entries(START[kind])) if (params.has(k)) f[kind][k] = typeof v === 'boolean' ? params.get(k) === '1' : typeof v === 'number' ? Number(params.get(k)) || 0 : params.get(k);
  if (f.armi.from && !GRADES.includes(f.armi.from)) f.armi.from = 'B';
  if (!HOW[f.armature.how]) f.armature.how = 'beaten';

  const of = (k) => items.filter(w => w.itemType === (k === 'armi' ? 3 : 2));
  const els = [...new Map(of('armi').filter(w => w.elementHash).map(w => [w.elementHash, w.element || 'Cinetico']))];
  const types = [...new Set(of('armi').map(w => w.type).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const tiered = (k) => of(k).some(w => w.gearTier);

  $app.innerHTML = `<div class="vx cl">
    <header class="vx-head"><div><p class="vx-eye">${esc(p.name || 'Il tuo arsenale')}</p><h1>Pulizia</h1></div>
      <div class="vx-headr"><p class="vx-sum">${many(of('armi').length, 'arma', 'armi')} · ${many(of('armature').length, 'armatura', 'armature')}${p.demo ? ' · <span class="vx-demo">profilo di prova</span>' : ''}</p>
        <nav class="vx-nav"><a href="#/me">Personaggi</a><a href="#/me/companion">Companion</a><a href="#/me/deposito">Tutti gli oggetti</a><a href="#/me/pulizia" class="on">Pulizia</a><a href="#/dotazioni">Dotazioni</a><button type="button" class="vx-refresh">Aggiorna</button></nav></div></header>
    <ol class="cl-say"><li>Segna qui cosa scartare.</li><li>Applica i lucchetti: in gioco resta bloccato quello che tieni e sbloccato quello che scarti.</li><li>In gioco apri il deposito e smonta quello che non ha il lucchetto.</li></ol>
    <p class="cl-note" aria-live="polite"></p>
    <section class="cl-list"></section>
    <section><h2 class="cl-h">Proposte</h2><div class="cl-kinds vx-kind"></div><div class="cl-bar"></div><div class="cl-props"></div></section>
    <section class="cl-safe"></section></div>`;
  const root = $app.querySelector('.cl'), $ = (s) => root.querySelector(s);
  $('.vx-refresh').onclick = onRefresh;

  const link = (it) => defLink('DestinyInventoryItemDefinition', it.hash) + (it.plugs?.length ? `?r=${it.plugs.map(x => `${x.i}:${x.hash}`).join(',')}${it.alt?.length ? `&v=${it.alt.map(x => x.hash).join('.')}` : ''}` : '');
  const info = (it, R) => {
    if (it.itemType === 3) return it.grade ? esc(gradeWhy(it.grade)) : esc((it.perks || []).filter(x => x.cat === 'frames').map(x => x.name).join(', ') || 'Nessun perk da mostrare');
    return `<span class="cl-st">${R.stats(it).map((v, i) => v ? `<span>${STATS[i]} <b>${v}</b></span>` : '').join('')}<span>Totale <b>${R.total(it)}</b></span></span>`;
  };
  const row = (it, R, tags, buttons, extra = '') => `<li class="cl-row" data-id="${it.instanceId}"><img class="ic" src="${img(it.icon)}" alt="" loading="lazy">
      <div class="cl-t"><a href="${link(it)}"><b>${esc(it.name)}</b></a>${gradeBadge(it.grade, esc)}
        <small>${esc([it.itemType === 2 && CLASSES[it.classType], it.type, it.element, it.gearTier && `livello ${it.gearTier}`, it.model, it.set?.name, it.power && `◆ ${it.power}`, it.where].filter(Boolean).join(' · '))}</small>
        <small>${info(it, R)}</small>${extra ? `<small>${extra}</small>` : ''}</div>
      <span class="cl-tags">${tags.filter(Boolean).map(t => `<i>${esc(t)}</i>`).join('')}</span><span class="cl-b">${buttons}</span></li>`;
  const btn = (set, label, it) => `<button type="button" class="vx-chip" data-mark="${set}" aria-label="${esc(`${label}: ${it.name}`)}">${label}</button>`;

  const select = (k, label, list) => `<label>${label} <select data-f="${k}">${list.map(([v, t]) => `<option value="${esc(v)}"${String(f[kind][k]) === String(v) ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
  const check = (k, label) => `<label class="cl-c"><input type="checkbox" data-f="${k}"${f[kind][k] ? ' checked' : ''}> ${label}</label>`;
  const drawBar = () => {
    $('.cl-kinds').innerHTML = ['armi', 'armature'].map(k => `<button type="button" data-kind="${k}" class="${kind === k ? 'on' : ''}" aria-pressed="${kind === k}">${k === 'armi' ? 'Armi' : 'Armature'}</button>`).join('');
    const tier = tiered(kind) ? select('tier', 'Livello', [[0, 'qualsiasi'], ...[2, 3, 4, 5].map(n => [n, `sotto il ${n}${n === 2 ? ' (e senza livello)' : ''}`])]) : '';
    const ends = `${check('master', 'Tieni quelle al capolavoro')}${check('locked', `Proponi anche quelle già bloccate <small>(${of(kind).filter(w => w.locked && !safe[w.instanceId]).length})</small>`)}
      <label class="cl-q"><input type="search" data-f="q" value="${esc(f[kind].q)}" placeholder="${kind === 'armi' ? 'Nome o perk' : 'Nome, set o archetipo'}" aria-label="Cerca tra le proposte"></label>`;
    $('.cl-bar').innerHTML = kind === 'armi' ? `
      ${select('from', 'Voto', [['A', 'tutto tranne S'], ...['B', 'C', 'D', 'E'].map(g => [g, `da ${g} in giù (${GRADE_LABEL[g].toLowerCase()} o peggio)`]), ['F', 'solo F'], ['', 'qualsiasi, anche senza voto']])}
      ${select('by', 'Conta', [['g', 'il voto migliore tra PvE e PvP'], ['pve', 'solo il PvE'], ['pvp', 'solo il PvP']])}
      ${select('type', 'Tipo', [['', 'tutti'], ...types.map(t => [t, t])])}${select('el', 'Elemento', [['', 'tutti'], ...els])}${tier}
      ${check('dup', 'Solo doppioni, tenendo le copie migliori')}${ends}` : `
      ${select('how', 'Proponi', Object.entries(HOW))}
      ${select('cls', 'Classe', [['', 'tutte'], ...Object.entries(CLASSES)])}${select('slot', 'Pezzo', [['', 'tutti'], ...Object.entries(SLOTS)])}${tier}
      <label>Totale sotto <input type="number" min="0" max="200" data-f="below" value="${f.armature.below || ''}" placeholder="qualsiasi"></label>
      ${f.armature.how === 'all' ? '' : check('set', 'Confronta solo pezzi dello stesso set')}${f.armature.how === 'best' ? check('model', 'Una per archetipo') + check('bonus', 'Una per terza statistica') : ''}
      ${check('exotic', 'Anche le esotiche')}${ends}`;
  };
  const drawProps = () => {
    const R = rules(items, safe, marks), a = kind === 'armi' ? { list: R.weapons(f.armi), why: new Map() } : R.armor(f.armature);
    shown = a.list;
    const one = kind === 'armi' ? 'quest\'arma' : 'quest\'armatura';
    $('.cl-props').innerHTML = `${kind === 'armature' ? '<p class="cl-hint">Le statistiche sono confrontate come se ogni pezzo fosse già al capolavoro, senza mod.</p>' : ''}${shown.length ? `<p class="cl-all"><button type="button" class="btn" data-all>${shown.length === 1 ? `Segna ${one}` : `Segna tutte le ${shown.length} ${kind}`}</button></p>
      <ul class="cl-rows">${shown.map(it => {
        const b = a.why.get(it.instanceId), c = R.copies(it);
        return row(it, R, [kind === 'armi' && (c > 1 ? `${c} copie` : 'Unica copia'), it.tierType === 6 && 'Esotica', it.masterwork && 'Capolavoro', it.locked && 'Bloccata'], btn('junk', 'Scarta', it) + btn('keep', 'Tieni sempre', it),
          b && `Hai di meglio: ${esc(b.name)}${b.gearTier ? `, livello ${b.gearTier}` : ''} (${R.stats(b).map((v, i) => v ? `${STATS[i]} ${v}` : '').filter(Boolean).join(', ')}; totale ${R.total(b)})`);
      }).join('')}</ul>` : '<p class="vx-none">Niente da proporre con questi filtri.</p>'}`;
  };
  const drawList = () => {
    const R = rules(items, safe, marks), list = items.filter(w => marks[w.instanceId] === 'junk'), n = Object.values(marks).filter(m => m === 'keep').length;
    $('.cl-list').innerHTML = list.length || n ? `<h2 class="cl-h">Da scartare <small>${list.length}</small></h2>
      <p class="cl-go"><button type="button" class="btn" data-locks>Applica i lucchetti in gioco</button>${list.length ? '<button type="button" class="vx-chip" data-clear>Svuota la lista</button>' : ''}</p>
      <label class="cl-c"><input type="checkbox" data-rest checked> Blocca anche tutto il resto, così in gioco senza lucchetto resta solo quello da scartare</label>
      <div data-out aria-live="polite"></div>
      ${list.length ? `<details class="cl-junk"${list.length < 13 ? ' open' : ''}><summary>Vedi la lista</summary><ul class="cl-rows">${list.map(it => row(it, R, [safe[it.instanceId] && `${SAFE[safe[it.instanceId]]}: resta fuori`, it.masterwork && 'Capolavoro', it.locked && 'Bloccata'], btn('', 'Togli dalla lista', it))).join('')}</ul></details>` : ''}` : '';
  };
  const drawSafe = () => {
    const R = rules(items, safe, marks), by = new Map();
    for (const w of items) { const k = marks[w.instanceId] === 'keep' ? 'keep' : safe[w.instanceId]; if (k) by.set(k, [...(by.get(k) || []), w]); }
    const order = ['keep', ...Object.keys(SAFE)].filter(k => by.has(k));
    $('.cl-safe').innerHTML = order.length ? `<h2 class="cl-h">Sempre escluse</h2>${order.map(k => `<details data-k="${k}"><summary>${k === 'keep' ? 'Da tenere sempre' : SAFE[k]} <small>${by.get(k).length}</small></summary>
      <ul class="cl-rows">${by.get(k).map(it => row(it, R, [], k === 'keep' ? btn('', 'Non proteggere più', it) : '')).join('')}</ul></details>`).join('')}` : '';
  };
  const drawNote = () => { $('.cl-note').innerHTML = note ? `${esc(note)}${undo ? ' <button type="button" class="vx-chip" data-undo>Annulla</button>' : ''}` : ''; };
  const draw = () => {
    const was = [...root.querySelectorAll('.cl-safe details[open], .cl-junk[open]')].map(d => d.dataset.k || 'junk');
    drawList(); drawProps(); drawSafe(); drawNote();
    was.forEach(k => root.querySelector(k === 'junk' ? '.cl-junk' : `.cl-safe [data-k="${k}"]`)?.setAttribute('open', ''));
  };

  // Una modifica alla volta; ognuna si può annullare.
  const change = async (set, said, back) => {
    if (busy || running) return;
    busy = true; root.classList.add('busy');
    const before = Object.fromEntries(Object.keys(set).map(id => [id, marks[id] || null]));
    try {
      const r = await post('me/junk', { set });
      take(r);
      undo = back ? null : before;
      note = said + (r.skipped ? ` ${many(r.skipped, 'oggetto è rimasto fuori', 'oggetti sono rimasti fuori')} perché nel frattempo protetti o non più tuoi.` : '');
    } catch (e) { note = e.message; undo = null; }
    busy = false; root.classList.remove('busy');
    if (root.isConnected) draw();
  };

  // I lucchetti: prima cosa cambia, poi la conferma, l'avanzamento e il risultato riletto dal profilo.
  const names = (ids) => `<ul class="cl-names">${ids.map(id => `<li>${esc(byId.get(id)?.name || 'Oggetto')}</li>`).join('')}</ul>`;
  const locks = async (ask) => {
    const out = $('[data-out]');
    if (running || busy || !out) return;
    out.innerHTML = '<p class="cl-hint">Controllo i lucchetti che hai in gioco…</p>';
    let plan;
    try { plan = await post('me/junk/plan', ask); } catch (e) { out.innerHTML = `<div class="error">${esc(e.message)}</div>`; return; }
    const off = plan.steps.filter(s => !s.lock).map(s => s.id), on = plan.steps.filter(s => s.lock).map(s => s.id), all = plan.steps.length;
    if (!all) { out.innerHTML = '<p>I lucchetti in gioco sono già a posto. Apri il deposito in gioco e smonta quello che non ha il lucchetto.</p>'; return; }
    const mins = Math.max(1, Math.round(all * 0.3 / 60));
    out.innerHTML = `<div class="cl-plan">${off.length ? `<details><summary>${many(off.length, 'oggetto da sbloccare', 'oggetti da sbloccare')}</summary>${names(off)}</details>` : ''}${on.length ? `<details><summary>${many(on.length, 'oggetto da bloccare', 'oggetti da bloccare')}</summary>${names(on)}</details>` : ''}
      <p class="cl-hint">Non si smonta e non si sposta niente. ${all > 100 ? `${mins === 1 ? 'Serve circa un minuto' : `Servono circa ${mins} minuti`}: puoi continuare a giocare.` : ''}</p>
      <p class="cl-go"><button type="button" class="btn" data-run>${ask.undo ? 'Rimetti com\'era' : 'Applica adesso'}</button><button type="button" class="vx-chip" data-no>Annulla</button></p></div>`;
    out.querySelector('[data-no]').onclick = () => { out.innerHTML = ''; };
    out.querySelector('[data-run]').onclick = async () => {
      running = true; root.classList.add('busy');
      out.innerHTML = `<div class="cl-plan"><progress max="${all}" value="0"></progress><p><span data-n>0</span> su ${all} <button type="button" class="vx-chip" data-stop>Ferma</button></p></div>`;
      out.querySelector('[data-stop]').onclick = (e) => { e.target.disabled = true; e.target.textContent = 'Mi fermo…'; post('me/junk/stop', {}).catch(() => {}); };
      let end = null, done = 0;
      try {
        await send('me/junk/run', { id: plan.id }, (m) => {
          if (m.end) end = m; else if (m.done) { done = m.done; out.querySelector('progress').value = done; out.querySelector('[data-n]').textContent = done; }
        });
        if (!end) throw new Error('Collegamento interrotto: premi Aggiorna per vedere a che punto è.');
      } catch (e) { end = { error: e.message }; }
      running = false; root.classList.remove('busy');
      if (!end.demo) for (const s of plan.steps) { const w = byId.get(s.id); if (w && end.left && !end.left.includes(s.id)) w.locked = s.lock; }
      draw();
      const box = $('[data-out]');
      if (!box) return;
      const back = done && !ask.undo ? '<p><button type="button" class="vx-chip" data-back>Rimetti i lucchetti com\'erano</button></p>' : '';
      box.innerHTML = `<div class="cl-plan">${end.demo ? `<p>Profilo di prova: ho solo simulato ${many(done, 'lucchetto', 'lucchetti')}, in gioco non è cambiato niente.</p>`
        : end.error ? `<div class="error">${esc(end.error)}</div>` : end.stopped ? `<p>Mi sono fermato dopo ${many(done, 'lucchetto', 'lucchetti')}. Per finire, applica di nuovo.</p>`
        : !end.left ? '<p>Finito, ma non sono riuscito a rileggere il profilo: controlla in gioco.</p>'
        : end.left.length ? `<p>${many(end.left.length, 'lucchetto non è cambiato', 'lucchetti non sono cambiati')}: riprova, oppure cambiali in gioco.</p>${names(end.left)}`
        : ask.undo ? '<p>I lucchetti sono tornati com\'erano.</p>' : `<p><b>Fatto.</b> Ora in gioco apri il deposito e smonta quello che non ha il lucchetto${ask.rest ? '. Controlla anche gli zaini dei personaggi' : ''}. Poi torna qui e premi Aggiorna.</p>`}${back}</div>`;
      box.querySelector('[data-back]')?.addEventListener('click', () => locks({ undo: true }));
    };
  };

  const remember = () => {
    const q = new URLSearchParams();
    if (kind === 'armature') q.set('tipo', kind);
    for (const [k, v] of Object.entries(START[kind])) if (f[kind][k] !== v) q.set(k, typeof v === 'boolean' ? (f[kind][k] ? '1' : '0') : String(f[kind][k]).trim());
    history.replaceState(null, '', `#/me/pulizia${q.size ? `?${q}` : ''}`);
  };
  root.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.kind) { kind = b.dataset.kind; remember(); drawBar(); drawProps(); }
    else if (b.dataset.mark !== undefined) {
      const id = b.closest('[data-id]').dataset.id, name = byId.get(id).name;
      change({ [id]: b.dataset.mark || null }, { junk: `${name}: da scartare.`, keep: `${name}: da tenere sempre.`, '': `${name}: segno tolto.` }[b.dataset.mark]);
    } else if ('all' in b.dataset) change(Object.fromEntries(shown.map(w => [w.instanceId, 'junk'])), `${many(shown.length, 'oggetto segnato', 'oggetti segnati')} da scartare.`);
    else if ('clear' in b.dataset) change(Object.fromEntries(items.filter(w => marks[w.instanceId] === 'junk').map(w => [w.instanceId, null])), 'Lista svuotata.');
    else if ('undo' in b.dataset) change(undo, 'Annullato.', true);
    else if ('locks' in b.dataset) locks({ rest: $('[data-rest]').checked });
  });
  let t = 0;
  root.addEventListener('input', (e) => {
    const k = e.target.dataset.f;
    if (e.target.matches('[data-rest]') && !running) $('[data-out]').innerHTML = ''; // il piano mostrato non vale più
    if (!k) return;
    clearTimeout(t);
    t = setTimeout(() => {
      const v = START[kind][k];
      f[kind][k] = typeof v === 'boolean' ? e.target.checked : typeof v === 'number' ? Number(e.target.value) || 0 : e.target.value;
      remember();
      if (k === 'how') drawBar();
      drawProps();
    }, ['q', 'below'].includes(k) ? 200 : 0);
  });
  drawBar(); draw();
}
