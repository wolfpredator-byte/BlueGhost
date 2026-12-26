// Tre impaginazioni del Builder (#/b-idee/<look>): i pannelli e la logica sono quelli di viewBuilder in app.js,
// qui si spostano soltanto in un'altra composizione.
//  guardiano: come la schermata del personaggio in gioco, slot intorno e un pannello laterale per scegliere.
//  banco:     alla DIM, riepilogo fisso a sinistra e i passi a schede.
//  passi:     un passo a schermo intero alla volta, con avanti e indietro.
export const BUILDER_LOOKS = ['guardiano', 'banco', 'passi'];

const SECTIONS = [['piano', /^1 ·/], ['classe', /^2 ·/], ['sotto', /^3 ·/], ['exoA', /^4 ·/], ['exoW', /^5 ·/], ['armi', /^6 ·/], ['mod', /^7 ·/],
  ['manuf', /^8 ·/], ['sin', /^9 ·/], ['stat', /^10 ·/], ['equip', /^11 ·/], ['salva', /^Salva/], ['salvate', /^Le tue build/]];
// Ogni voce apre uno o più pannelli.
const STEPS = [
  { k: 'piano', show: ['piano'], t: 'Attività', lead: 'Cosa ti chiede il gioco: da qui dipendono consigli e controllo.' },
  { k: 'sotto', show: ['sotto'], t: 'Sottoclasse', lead: 'Super, abilità, aspetti e frammenti: il cuore della build.' },
  { k: 'exoA', show: ['exoA'], t: 'Armatura esotica', lead: 'Un solo pezzo esotico: decide spesso tutto il resto.' },
  { k: 'exoW', show: ['exoW'], t: 'Arma esotica', lead: 'Prende uno dei tre slot delle armi.' },
  { k: 'armi', show: ['armi'], t: 'Altre armi', lead: 'Una per slot, con i perk che contano nelle sinergie.' },
  { k: 'mod', show: ['mod'], t: 'Mod delle armature', lead: 'Fino a tre per pezzo, finché basta l\'energia.' },
  { k: 'manuf', show: ['manuf'], t: 'Manufatto', lead: 'Le caratteristiche stagionali da attivare in gioco.' },
  { k: 'sin', show: ['sin'], t: 'Controllo e sinergie', lead: 'Cosa copre la build, quali posti sono sprecati e come si collegano i pezzi.' },
  { k: 'stat', show: ['stat'], t: 'Statistiche', lead: 'Gli obiettivi, e le armature tue che ci arrivano.' },
  { k: 'fine', show: ['equip', 'salva', 'salvate'], t: 'Equipaggia e salva', lead: 'Controlla cosa cambia, poi indossala o salvala tra le tue dotazioni.' },
];
const CLEARABLE = new Set(['piano', 'sotto', 'exoA', 'exoW', 'armi', 'mod', 'manuf', 'stat']);
const WEAPON = { kinetic: 'Cinetica', energy: 'Energetica', power: 'Pesante' };
const ARMOR = { helmet: 'Elmo', arms: 'Guanti', chest: 'Corazza', legs: 'Gambali', classItem: 'Oggetto di classe' };

export function applyBuilderLook(look, { $app, summary, esc, actions = null, view = '' }) {
  const secs = {};
  for (const el of $app.querySelectorAll(':scope > section.panel')) {
    const t = el.querySelector('h3')?.textContent.trim() || '';
    const k = SECTIONS.find(([, re]) => re.test(t))?.[0];
    if (k) { secs[k] = el; el.dataset.k = k; el.classList.add('bx-sec'); }
  }
  const steps = STEPS.filter(s => s.show.some(k => secs[k]));
  const memo = `bx-${look}`;
  // vista=stat (da "Ottimizza armatura" nelle Dotazioni) apre subito quel pannello.
  let open = (view && steps.some(st => st.k === view) ? view : '') || sessionStorage.getItem(memo) || (look === 'guardiano' ? '' : steps[0].k);
  if (open && !steps.some(s => s.k === open)) open = steps[0].k;

  const ic = (src, cls = '') => src ? `<img class="${cls}" src="${esc(src)}" alt="" loading="lazy">` : `<span class="${cls} bx-none"></span>`;
  const icons = (l, n = 99) => l.slice(0, n).map(p => `<img src="${esc(p.icon)}" alt="" title="${esc(p.name)}" loading="lazy">`).join('');
  const classNav = (s) => `<nav class="bx-cls">${Object.entries(s.classes).map(([k, l]) => `<a href="${s.base}?c=${k}" class="${Number(k) === s.cls ? 'on' : ''}">${l}</a>`).join('')}</nav>`;
  const title = (s) => s.sub ? s.sub.name : `${s.clsName}: scegli la sottoclasse`;
  const statBars = (s) => (s.order || s.statNames.map((_, i) => i)).map(i => { const n = s.statNames[i], off = s.ignored?.has(i), mx = s.maxes?.[i] ?? 200;
    return `<div class="bx-stat ${off ? 'off' : ''}"><span>${n}</span><i><u style="width:${Math.min(100, s.targets[i] / 2 || 0)}%"></u>${mx < 200 ? `<s style="left:${mx / 2}%"></s>` : ''}${s.bonus[i] ? `<em class="${s.bonus[i] < 0 ? 'neg' : ''}" style="width:${Math.min(100, Math.abs(s.bonus[i]) / 2)}%"></em>` : ''}</i><b>${off ? 'ignorata' : s.targets[i] ? `${s.targets[i]}${mx < 200 ? `–${mx}` : ''}` : mx < 200 ? `≤${mx}` : '–'}</b></div>`; }).join('');
  const weaponIn = (s, slot) => s.w?.slot === slot ? { ...s.w, ex: true, open: 'exoW' } : { ...(s.guns.find(g => g.slot === slot) || {}), open: 'armi' };
  const armorIn = (s, slot) => {
    const piece = s.pieces.find(p => p.slot === slot), ex = s.x?.slot === slot;
    return { name: piece?.name || (ex ? s.x.name : ''), icon: piece?.icon || (ex ? s.x.icon : ''), ex, mods: s.mods.find(m => m.slot === slot).list };
  };
  const tile = (open, label, it, extra = '') => `<button type="button" class="bx-tile ${it.ex ? 'ex' : ''} ${it.name ? '' : 'empty'}" data-open="${open}">
    ${ic(it.icon, 'bx-ic')}<span class="bx-t"><small>${label}</small><b>${esc(it.name || 'Vuoto')}</b>${it.sub ? `<em>${esc(it.sub)}</em>` : ''}</span>${extra}</button>`;

  const root = document.createElement('div');
  root.className = `bx bx-${look}`;
  const body = document.createElement('div');
  body.className = 'bx-body';
  for (const s of Object.values(secs)) body.append(s);

  if (look === 'guardiano') root.innerHTML = `<div class="bx-g-view"></div>
    <aside class="bx-drawer" aria-label="Scelta"><header><small>Scegli</small><b class="bx-drawer-t"></b><button type="button" class="bx-clear" data-act="clear">Rimuovi tutto</button><button type="button" class="bx-x" data-close aria-label="Chiudi">×</button></header></aside>`;
  if (look === 'banco') root.innerHTML = `<aside class="bx-b-side"></aside><div class="bx-b-main"><nav class="bx-tabs" role="tablist"></nav></div>`;
  if (look === 'passi') root.innerHTML = `<nav class="bx-p-rail"></nav><div class="bx-p-stage"><header class="bx-p-head"></header></div><footer class="bx-p-foot"></footer>`;
  root.querySelector('.bx-drawer, .bx-b-main, .bx-p-stage').append(body);
  $app.replaceChildren(root);

  const show = () => {
    const st = steps.find(s => s.k === open);
    for (const [k, el] of Object.entries(secs)) el.hidden = !st?.show.includes(k);
    root.classList.toggle('bx-open', !!st);
    sessionStorage.setItem(memo, open || '');
  };

  // ---------- Schermata del Guardiano ----------
  const drawGuardiano = (s) => {
    root.style.setProperty('--art', s.sub?.image ? `url("${s.sub.image}")` : 'none');
    root.querySelector('.bx-g-view').innerHTML = `<header class="bx-head"><div><small>${s.clsName} · Builder${s.name ? ` · ${esc(s.name)}` : ''}</small><h1>${esc(title(s))}</h1></div>${classNav(s)}</header>
      ${actions ? `<div class="bx-tools" role="toolbar" aria-label="Comandi della build">
        <button type="button" data-act="undo" ${s.canUndo ? '' : 'disabled'} title="Annulla">↶ Annulla</button><button type="button" data-act="redo" ${s.canRedo ? '' : 'disabled'} title="Ripeti">↷ Ripeti</button>
        <i></i>${s.profile ? '<button type="button" data-act="fill" title="Riempie solo le parti vuote con quello che il personaggio indossa">Riempi dagli equipaggiati</button><button type="button" data-act="sync" title="Tutta la build come la indossa il personaggio adesso">Sincronizza da equipaggiati</button>' : ''}
        <button type="button" data-act="random" title="Sottoclasse, esotiche e armi a caso tra quelle che hai">Randomizza</button><button type="button" data-act="clear-all">Svuota tutto</button>
        <i></i><a href="#/b-guida?${esc(s.query)}">Rivedi passo per passo</a><a href="#/dotazioni">Le mie dotazioni →</a><span class="bx-tools-msg" aria-live="polite"></span></div>` : ''}
      <div class="bx-g-stage">
        <div class="bx-g-col">
          <h2>Sottoclasse</h2>
          <button type="button" class="bx-g-sub ${s.sub ? '' : 'empty'}" data-open="sotto">${ic(s.sub?.icon, 'bx-g-subic')}<span><b>${esc(s.sub?.name || 'Scegli la sottoclasse')}</b>
            <span class="bx-picks">${icons(s.picks, 14) || '<em>Super, abilità, aspetti e frammenti</em>'}</span></span></button>
          <h2>Armi <button type="button" class="bx-chip ${s.w ? 'on' : ''}" data-open="exoW">Esotica: ${esc(s.w?.name || 'scegli')}</button></h2>
          ${Object.entries(WEAPON).map(([slot, l]) => { const it = weaponIn(s, slot); return tile(it.open, l, { ...it, sub: it.ex ? 'Esotica' : it.type }); }).join('')}
        </div>
        <div class="bx-g-mid">
          <div class="bx-g-emblem">${s.sub?.icon ? `<img src="${esc(s.sub.icon)}" alt="">` : ''}</div>
          <button type="button" class="bx-g-stats" data-open="stat"><small>Statistiche che vuoi</small>${statBars(s)}<em>Trova le armature tra le tue →</em></button>
          <button type="button" class="bx-mini" data-open="piano"><small>Attività</small><em>${esc(s.use ? [s.use, ...(s.needs || [])].join(' · ') : 'Scegli per cosa ti serve la build')}</em></button>
          <div class="bx-g-pair">
            <button type="button" class="bx-mini" data-open="manuf"><small>Manufatto</small><span class="bx-picks">${icons(s.art, 8) || `<em>${esc(s.relic || 'Nessuna scelta')}</em>`}</span></button>
            <button type="button" class="bx-mini" data-open="sin"><small>Controllo e sinergie</small><em>Cosa copre e cosa manca</em></button>
          </div>
        </div>
        <div class="bx-g-col">
          <h2>Armatura <button type="button" class="bx-chip ${s.x ? 'on' : ''}" data-open="exoA">Esotica: ${esc(s.x?.name || 'scegli')}</button></h2>
          ${Object.entries(ARMOR).map(([slot, l]) => { const it = armorIn(s, slot); return tile(it.ex && !s.pieces.length ? 'exoA' : 'mod', l, it,
            `<span class="bx-mods">${it.mods.map(m => `<img src="${esc(m.icon)}" alt="" title="${esc(m.name)}">`).join('')}${Array(3 - it.mods.length).fill('<i></i>').join('')}</span>`); }).join('')}
        </div>
      </div>
      <footer class="bx-g-foot">${secs.equip ? '<button type="button" class="bx-cta" data-open="fine">Equipaggia</button>' : ''}<button type="button" class="bx-ghost" data-open="fine">Salva e condividi</button></footer>`;
    const st = steps.find(x => x.k === open);
    root.querySelector('.bx-drawer-t').textContent = st?.t || '';
    root.querySelector('.bx-clear').hidden = !actions || !CLEARABLE.has(open);
    root.querySelectorAll('[data-open]').forEach(b => b.classList.toggle('cur', b.dataset.open === open));
  };

  // ---------- Banco di lavoro ----------
  const drawBanco = (s) => {
    root.style.setProperty('--art', s.sub?.image ? `url("${s.sub.image}")` : 'none');
    const row = (k, label, inner) => `<button type="button" class="bx-row ${open === k ? 'cur' : ''}" data-open="${k}"><small>${label}</small><span>${inner}</span></button>`;
    const line = (it, empty) => it?.name ? `${ic(it.icon, 'bx-ri')}<b>${esc(it.name)}</b>` : `<em>${empty}</em>`;
    root.querySelector('.bx-b-side').innerHTML = `<div class="bx-b-hero"><small>${s.clsName} · Builder</small><h1>${esc(title(s))}</h1>${classNav(s)}</div>
      ${row('piano', 'Attività', `<em>${esc(s.use || 'Da scegliere')}</em>`)}
      ${row('sotto', 'Sottoclasse', `<span class="bx-picks">${icons(s.picks, 16) || '<em>Nessuna scelta</em>'}</span>`)}
      ${row('exoA', 'Armatura esotica', line(s.x, 'Da scegliere'))}
      ${row('exoW', 'Arma esotica', line(s.w, 'Da scegliere'))}
      ${row('armi', 'Armi', Object.entries(WEAPON).map(([slot, l]) => { const it = weaponIn(s, slot); return `<span class="bx-wl ${it.ex ? 'ex' : ''}">${ic(it.icon, 'bx-ri')}${esc(it.name || l)}</span>`; }).join(''))}
      ${row('mod', 'Mod', `<span class="bx-modgrid">${s.mods.map(m => `<span title="${ARMOR[m.slot]}">${m.list.map(x => `<img src="${esc(x.icon)}" alt="" title="${esc(x.name)}">`).join('')}${Array(3 - m.list.length).fill('<i></i>').join('')}</span>`).join('')}</span>`)}
      ${row('manuf', 'Manufatto', `<span class="bx-picks">${icons(s.art, 12) || '<em>Nessuna scelta</em>'}</span>`)}
      ${row('sin', 'Controllo e sinergie', '<em>Cosa copre e cosa manca</em>')}
      ${row('stat', 'Statistiche', `<span class="bx-stats">${statBars(s)}</span>`)}
      <div class="bx-b-act">${secs.equip ? '<button type="button" class="bx-cta" data-open="fine">Equipaggia</button>' : ''}<button type="button" class="bx-ghost" data-open="fine">Salva</button></div>`;
    root.querySelector('.bx-tabs').innerHTML = steps.map((st, n) => `<button type="button" role="tab" aria-selected="${st.k === open}" data-open="${st.k}"><i>${n + 1}</i>${st.t}</button>`).join('');
  };

  // ---------- Passi guidati ----------
  const drawPassi = (s) => {
    root.style.setProperty('--art', s.sub?.image ? `url("${s.sub.image}")` : 'none');
    const n = steps.findIndex(x => x.k === open), st = steps[n];
    const note = { piano: s.use, sotto: s.sub?.name, exoA: s.x?.name, exoW: s.w?.name, armi: s.guns.length ? `${s.guns.length} scelte` : '', mod: s.mods.reduce((a, m) => a + m.list.length, 0) || '',
      manuf: s.art.length || '', stat: s.targets.some(Boolean) ? 'impostate' : '' };
    root.querySelector('.bx-p-rail').innerHTML = steps.map((x, i) => `<button type="button" data-open="${x.k}" class="${i < n ? 'done' : ''} ${i === n ? 'cur' : ''}"><i>${i + 1}</i><span>${x.t}<em>${esc(String(note[x.k] || ''))}</em></span></button>`).join('');
    root.querySelector('.bx-p-head').innerHTML = `<small>Passo ${n + 1} di ${steps.length} · ${s.clsName}</small><h1>${st.t}</h1><p>${st.lead}</p>${st.k === 'sotto' ? classNav(s) : ''}`;
    const prev = steps[n - 1], next = steps[n + 1];
    root.querySelector('.bx-p-foot').innerHTML = `${prev ? `<button type="button" class="bx-ghost" data-open="${prev.k}">← ${prev.t}</button>` : '<span></span>'}
      <div class="bx-p-mini">${ic(s.sub?.icon)}${s.x ? ic(s.x.icon) : ''}${s.w ? ic(s.w.icon) : ''}${s.guns.map(g => ic(g.icon)).join('')}<span>${esc(s.sub?.name || 'Nessuna sottoclasse')}</span></div>
      ${next ? `<button type="button" class="bx-cta" data-open="${next.k}">${next.t} →</button>` : '<span></span>'}`;
  };

  const draw = { guardiano: drawGuardiano, banco: drawBanco, passi: drawPassi }[look];
  const refresh = () => { if (document.contains(root)) draw(summary()); };
  root.addEventListener('click', async (e) => {
    const a = e.target.closest('[data-act]');
    if (a && actions) {
      const k = a.dataset.act, msg = root.querySelector('.bx-tools-msg');
      // Svuotare chiede conferma con un secondo clic, come in DIM.
      if ((k === 'clear-all' || k === 'clear' || k === 'sync') && a.dataset.sure !== '1') { a.dataset.sure = '1'; a.dataset.was = a.textContent; a.textContent = 'Confermi?'; return; }
      try {
        if (k === 'undo') actions.undo(); else if (k === 'redo') actions.redo();
        else if (k === 'clear') actions.clear(open); else if (k === 'clear-all') actions.clear('all');
        else if (k === 'random') actions.randomize();
        else if (k === 'fill' || k === 'sync') { a.disabled = true; await actions.fromEquipped(k); }
      } catch (err) { if (msg) msg.textContent = err.message; a.disabled = false; if (a.dataset.was) a.textContent = a.dataset.was; a.dataset.sure = ''; }
      return;
    }
    const b = e.target.closest('[data-open], [data-close]');
    if (!b || b.closest('.bx-body')) return;
    const was = open;
    open = b.hasAttribute('data-close') || (look === 'guardiano' && b.dataset.open === open) ? '' : b.dataset.open;
    show(); refresh();
    if (look !== 'guardiano' && open !== was) window.scrollTo({ top: 0 });
    if (look === 'guardiano' && open) root.querySelector('.bx-drawer').scrollTop = 0;
  });
  const esc0 = (e) => { if (!document.contains(root)) return document.removeEventListener('keydown', esc0); if (e.key === 'Escape' && look === 'guardiano' && open) { open = ''; show(); refresh(); } };
  document.addEventListener('keydown', esc0);
  show(); refresh();
  return { refresh };
}
