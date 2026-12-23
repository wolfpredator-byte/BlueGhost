// Pulizia del deposito (#/me/pulizia): il sito propone le armi da scartare, la persona conferma, poi si portano sul personaggio e si smontano in gioco.
import { GRADES, GRADE_LABEL, gradeBadge, gradeWhy } from './roll-grade.js';
import { SAFE, usedByBuilds, bestCopies, propose } from './cleanup-rules.js';

const many = (n, one, more) => `${n} ${n === 1 ? one : more}`;

export function viewCleanup(p, params, { $app, esc, img, first, localBuilds, post, defLink, equipFlow, onRefresh }) {
  const cls = (c) => c.className;
  const weapons = [
    ...p.vault.map(it => ({ ...it, where: 'Deposito' })),
    ...p.characters.flatMap(c => [...c.weapons.map(it => ({ ...it, where: cls(c), worn: true })), ...c.carried.map(it => ({ ...it, where: cls(c) }))]),
  ].filter(it => it.itemType === 3 && it.instanceId);
  const ids = weapons.map(w => ({ id: w.instanceId, name: w.name }));
  // Anche le build salvate solo in questo browser proteggono le loro armi.
  const local = usedByBuilds(localBuilds, ids, (h) => weapons.find(w => String(w.hash) === h)?.name);
  let marks, safe, undo = null, note = '', busy = false;
  const take = (r) => { marks = r.marks; safe = { ...r.safe }; for (const id of local) safe[id] ??= 'build'; };
  take(first);

  const f = { from: params.has('voto') ? params.get('voto') : 'B', dup: params.get('doppioni') === '1', el: params.get('el') || '', type: params.get('arma') || '', q: params.get('q') || '' };
  if (f.from && !GRADES.includes(f.from)) f.from = 'B';
  const els = [...new Map(weapons.filter(w => w.elementHash).map(w => [w.elementHash, w])).values()];
  const types = [...new Set(weapons.map(w => w.type).filter(Boolean))].sort((a, b) => a.localeCompare(b));

  $app.innerHTML = `<div class="vx cl">
    <header class="vx-head"><div><p class="vx-eye">${esc(p.name || 'Il tuo arsenale')}</p><h1>Pulizia</h1></div>
      <div class="vx-headr"><p class="vx-sum">${many(weapons.length, 'arma', 'armi')}${p.demo ? ' · <span class="vx-demo">profilo di prova</span>' : ''}</p>
        <nav class="vx-nav"><a href="#/me">Personaggi</a><a href="#/me/deposito">Tutti gli oggetti</a><a href="#/me/pulizia" class="on">Pulizia</a><a href="#/me/loadout">Loadout</a><button type="button" class="vx-refresh">Aggiorna</button></nav></div></header>
    <p class="cl-say">Scegli i filtri e segna le armi da scartare. Il sito non smonta niente: porta le armi segnate sul personaggio, poi le smonti tu in gioco.</p>
    <p class="cl-note" aria-live="polite"></p>
    <section class="cl-list"></section>
    <section><h2 class="cl-h">Proposte</h2><div class="cl-bar"></div><div class="cl-props"></div></section>
    <section class="cl-safe"></section></div>`;
  const root = $app.querySelector('.cl'), $ = (s) => root.querySelector(s);
  $('.vx-refresh').onclick = onRefresh;

  const link = (it) => defLink('DestinyInventoryItemDefinition', it.hash) + (it.plugs?.length ? `?r=${it.plugs.map(x => `${x.i}:${x.hash}`).join(',')}${it.alt?.length ? `&v=${it.alt.map(x => x.hash).join('.')}` : ''}` : '');
  const row = (it, tags, buttons) => `<li class="cl-row" data-id="${it.instanceId}"><img class="ic" src="${img(it.icon)}" alt="" loading="lazy">
      <div class="cl-t"><a href="${link(it)}"><b>${esc(it.name)}</b></a>${gradeBadge(it.grade, esc)}
        <small>${esc([it.type, it.element, it.power && `◆ ${it.power}`, it.where].filter(Boolean).join(' · '))}</small>
        <small>${it.grade ? esc(gradeWhy(it.grade)) : esc((it.perks || []).filter(x => x.cat === 'frames').map(x => x.name).join(', ') || 'Nessun perk da mostrare')}</small></div>
      <span class="cl-tags">${tags.filter(Boolean).map(t => `<i>${esc(t)}</i>`).join('')}</span><span class="cl-b">${buttons}</span></li>`;
  const btn = (set, text, it) => `<button type="button" class="vx-chip" data-mark="${set}" aria-label="${esc(`${text}: ${it.name}`)}">${text}</button>`;
  let shown = [];

  const drawBar = () => {
    $('.cl-bar').innerHTML = `
      <label>Voto <select data-f="from">${['B', 'C', 'D', 'E'].map(g => `<option value="${g}"${f.from === g ? ' selected' : ''}>da ${g} in giù (${GRADE_LABEL[g].toLowerCase()} o peggio)</option>`).join('')}
        <option value="F"${f.from === 'F' ? ' selected' : ''}>solo F</option><option value="A"${f.from === 'A' ? ' selected' : ''}>tutto tranne S</option><option value=""${!f.from ? ' selected' : ''}>qualsiasi, anche senza voto</option></select></label>
      <label>Tipo <select data-f="type"><option value="">tutti</option>${types.map(t => `<option${f.type === t ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></label>
      <label>Elemento <select data-f="el"><option value="">tutti</option>${els.map(w => `<option value="${w.elementHash}"${f.el === w.elementHash ? ' selected' : ''}>${esc(w.element || 'Cinetico')}</option>`).join('')}</select></label>
      <label class="cl-dup"><input type="checkbox" data-f="dup"${f.dup ? ' checked' : ''}> Solo doppioni, tenendo le copie migliori</label>
      <label class="cl-q"><input type="search" data-f="q" value="${esc(f.q)}" placeholder="Nome o perk" aria-label="Cerca tra le proposte"></label>`;
  };
  const drawProps = () => {
    const { count } = bestCopies(weapons, safe, marks);
    shown = propose(weapons, safe, marks, f);
    $('.cl-props').innerHTML = shown.length ? `<p class="cl-all"><button type="button" class="btn" data-all>${shown.length === 1 ? 'Segna quest\'arma' : `Segna tutte le ${shown.length} armi`}</button></p>
      <ul class="cl-rows">${shown.map(it => row(it, [count(it) > 1 ? `${count(it)} copie` : 'Unica copia', it.masterwork && 'Capolavoro'], btn('junk', 'Scarta', it) + btn('keep', 'Tieni sempre', it))).join('')}</ul>`
      : '<p class="vx-none">Nessuna arma da proporre con questi filtri.</p>';
  };
  const drawList = () => {
    const list = weapons.filter(w => marks[w.instanceId] === 'junk'), ok = list.filter(w => !safe[w.instanceId]);
    $('.cl-list').innerHTML = list.length ? `<h2 class="cl-h">Da scartare <small>${list.length}</small></h2>
      ${ok.length ? `<p class="cl-go">${p.characters.map(c => `<button type="button" class="btn" data-go="${c.id}">Porta su ${esc(cls(c))}</button>`).join('')}<button type="button" class="vx-chip" data-clear>Svuota la lista</button></p>
      <p class="cl-hint">Ogni personaggio tiene al massimo nove armi per slot oltre a quella equipaggiata. Se non ci stanno tutte, smonta le prime in gioco, premi Aggiorna e ripeti.</p>` : ''}
      <div data-out></div><ul class="cl-rows">${list.map(it => row(it, [safe[it.instanceId] && `${SAFE[safe[it.instanceId]]}: resta dov'è`, it.masterwork && 'Capolavoro'], btn('', 'Togli dalla lista', it))).join('')}</ul>` : '';
  };
  const drawSafe = () => {
    const by = new Map();
    for (const w of weapons) { const k = safe[w.instanceId] || (marks[w.instanceId] === 'keep' && 'keep'); if (k) by.set(k, [...(by.get(k) || []), w]); }
    const order = ['keep', ...Object.keys(SAFE)].filter(k => by.has(k));
    $('.cl-safe').innerHTML = order.length ? `<h2 class="cl-h">Sempre escluse</h2>${order.map(k => `<details data-k="${k}"><summary>${k === 'keep' ? 'Da tenere sempre' : SAFE[k]} <small>${by.get(k).length}</small></summary>
      ${k === 'locked' ? '<p class="cl-hint">Per proporle, sbloccale in gioco e premi Aggiorna.</p>' : ''}
      <ul class="cl-rows">${by.get(k).map(it => row(it, [], k === 'keep' ? btn('', 'Non proteggere più', it) : '')).join('')}</ul></details>`).join('')}` : '';
  };
  const drawNote = () => { $('.cl-note').innerHTML = note ? `${esc(note)}${undo ? ' <button type="button" class="vx-chip" data-undo>Annulla</button>' : ''}` : ''; };
  const draw = () => {
    const open = [...root.querySelectorAll('.cl-safe details[open]')].map(d => d.dataset.k);
    drawList(); drawProps(); drawSafe(); drawNote();
    open.forEach(k => root.querySelector(`.cl-safe [data-k="${k}"]`)?.setAttribute('open', ''));
  };

  // Una modifica alla volta; ognuna si può annullare.
  const change = async (set, text, back) => {
    if (busy) return;
    busy = true; root.classList.add('busy');
    const before = Object.fromEntries(Object.keys(set).map(id => [id, marks[id] || null]));
    try {
      const r = await post({ set });
      take(r);
      undo = back ? null : before;
      note = text + (r.skipped ? ` ${many(r.skipped, 'arma è rimasta fuori', 'armi sono rimaste fuori')} perché nel frattempo protette o non più tue.` : '');
    } catch (e) { note = e.message; undo = null; }
    busy = false; root.classList.remove('busy');
    if (root.isConnected) draw();
  };
  const remember = () => {
    const q = new URLSearchParams();
    if (f.from !== 'B') q.set('voto', f.from);
    for (const [k, v] of [['doppioni', f.dup && '1'], ['el', f.el], ['arma', f.type], ['q', f.q.trim()]]) if (v) q.set(k, v);
    history.replaceState(null, '', `#/me/pulizia${q.size ? `?${q}` : ''}`);
  };
  root.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.mark !== undefined) {
      const id = b.closest('[data-id]').dataset.id, name = weapons.find(w => w.instanceId === id).name;
      change({ [id]: b.dataset.mark || null }, { junk: `${name}: da scartare.`, keep: `${name}: da tenere sempre.`, '': `${name}: tolta.` }[b.dataset.mark]);
    } else if ('all' in b.dataset) change(Object.fromEntries(shown.map(w => [w.instanceId, 'junk'])), `${many(shown.length, 'arma segnata', 'armi segnate')} da scartare.`);
    else if ('clear' in b.dataset) change(Object.fromEntries(weapons.filter(w => marks[w.instanceId] === 'junk').map(w => [w.instanceId, null])), 'Lista svuotata.');
    else if ('undo' in b.dataset) change(undo, 'Annullato.', true);
    else if (b.dataset.go) equipFlow($('[data-out]'), { character: b.dataset.go, junk: true }, { go: 'Porta adesso', busy: 'Sto spostando…', done: 'Armi pronte da smontare in gioco', same: 'Le armi segnate sono già su questo personaggio: smontale in gioco.', place: false });
  });
  let t = 0;
  root.addEventListener('input', (e) => {
    const k = e.target.dataset.f;
    if (!k) return;
    clearTimeout(t);
    t = setTimeout(() => { f[k] = k === 'dup' ? e.target.checked : e.target.value; remember(); drawProps(); }, k === 'q' ? 150 : 0);
  });
  drawBar(); draw();
}
