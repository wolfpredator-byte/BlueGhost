// Tre impaginazioni del Builder (#/b-idee/<look>): i pannelli e la logica sono quelli di viewBuilder in app.js,
// qui si spostano soltanto in un'altra composizione.
//  guardiano: come la schermata del personaggio in gioco, slot intorno e un pannello laterale per scegliere.
//  banco:     alla DIM, riepilogo fisso a sinistra e i passi a schede.
//  passi:     un passo a schermo intero alla volta, con avanti e indietro.
//  personaggio, sottoclasse, modifiche: le tre schermate del gioco (builder-gioco.js), stesso cassetto della Schermata del Guardiano.
import { GAME_LOOKS, drawGame, gameShell, gameTips, armorPicker, armeria, statSheet, activitySheet, loadActs, fineSheet, watchEquip, modSheet, embers, SUBSW_KEY } from './builder-gioco.js';
import { slotMenu, menuTitle, placeMenu } from './builder-menu.js';
export const BUILDER_LOOKS = ['guardiano', 'banco', 'passi', ...GAME_LOOKS];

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
  // Solo nelle schermate del gioco: dal pezzo si apre tutto quello che può andare in quel posto, esotiche e leggendarie insieme.
  { k: 'arma', show: ['exoW', 'armi'], t: 'Armi', lead: 'Esotiche e leggendarie per i tre slot.', gx: true },
  { k: 'armatura', show: ['exoA', 'stat'], t: 'Armature', lead: 'L\'esotica, poi le armature tue che arrivano alle statistiche.', gx: true },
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
  const steps = STEPS.filter(s => (!s.gx || GAME_LOOKS.includes(look)) && s.show.some(k => secs[k]));
  const memo = `bx-${look}`;
  const drawer = look === 'guardiano' || GAME_LOOKS.includes(look); // le scelte si aprono in un cassetto laterale
  // vista=stat (da "Ottimizza armatura" nelle Dotazioni) apre subito quel pannello.
  // Un menu resta aperto se la schermata si ridisegna, non se ci si torna da un'altra pagina (app.js toglie bx-last uscendo dal Builder).
  if (GAME_LOOKS.includes(look) && sessionStorage.getItem('bx-last') !== look) { sessionStorage.removeItem(memo); sessionStorage.setItem('bx-last', look); }
  let open = (view && steps.some(st => st.k === view) ? view : '') || sessionStorage.getItem(memo) || (drawer ? '' : steps[0].k);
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

  if (drawer) root.innerHTML = `<div class="${look === 'guardiano' ? 'bx-g-view' : 'gx-view'}"></div>
    <aside class="bx-drawer" aria-label="Scelta"><header><small>Scegli</small><b class="bx-drawer-t"></b><button type="button" class="bx-clear" data-act="clear">Rimuovi tutto</button><a class="bx-guide-step" hidden>✦ Guidami in questo passo</a><button type="button" class="bx-x" data-close aria-label="Chiudi">×</button></header></aside>`;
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

  // La guida (builder-guida.js) usa le stesse chiavi nell'indirizzo: ci si passa con la build dentro, al passo del cassetto aperto.
  const GUIDE_STEP = { sotto: 'sotto', exoA: 'eso', exoW: 'eso', armi: 'armi', arma: 'armi', armatura: 'eso', mod: 'mod', manuf: 'manuf', stat: 'stat', sin: 'verifica', fine: 'verifica' };
  const guideLink = (s, k) => `#/b-guida?passo=${s.use && GUIDE_STEP[k] || 'missione'}&${s.link || s.query}`; // si comincia sempre da cosa vuoi fare

  // ---------- Schermata del Guardiano ----------
  const drawGuardiano = (s) => {
    root.style.setProperty('--art', s.sub?.image ? `url("${s.sub.image}")` : 'none');
    root.querySelector('.bx-g-view').innerHTML = `<header class="bx-head"><div><small>${s.clsName} · Builder${s.name ? ` · ${esc(s.name)}` : ''}</small><h1>${esc(title(s))}</h1></div>${classNav(s)}</header>
      ${actions ? `<div class="bx-tools" role="toolbar" aria-label="Comandi della build">
        <a class="bx-guide" href="${esc(guideLink(s, open))}" title="La creazione guidata, con questa build già dentro: traguardi, consigli tra i tuoi pezzi e correzioni">✦ Guidami</a><i></i>
        <button type="button" data-act="undo" ${s.canUndo ? '' : 'disabled'} title="Annulla">↶ Annulla</button><button type="button" data-act="redo" ${s.canRedo ? '' : 'disabled'} title="Ripeti">↷ Ripeti</button>
        <i></i>${s.profile ? '<button type="button" data-act="fill" title="Riempie solo le parti vuote con quello che il personaggio indossa">Riempi dagli equipaggiati</button><button type="button" data-act="sync" title="Tutta la build come la indossa il personaggio adesso">Sincronizza da equipaggiati</button>' : ''}
        <button type="button" data-act="random" title="Sottoclasse, esotiche e armi a caso tra quelle che hai">Randomizza</button><button type="button" data-act="clear-all">Svuota tutto</button>
        <i></i><a href="#/dotazioni">Le mie dotazioni →</a><span class="bx-tools-msg" aria-live="polite"></span></div>` : ''}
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
    const gs = root.querySelector('.bx-guide-step');
    if (gs) { gs.hidden = !actions || !GUIDE_STEP[open]; gs.href = guideLink(s, open); }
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

  // Le schermate del gioco: la composizione è in builder-gioco.js, il cassetto e i comandi restano questi.
  const drawGx = (s) => {
    root.querySelector('.gx-view').innerHTML = gameShell(look, s, { esc, actions, guide: guideLink(s, ''), hasEquip: !!secs.equip }) + drawGame(look, s, { esc, sub: gxSub });
    const st = steps.find(x => x.k === open);
    if (fx) { const el = s.more?.sub?.element || 'solare'; fx.set(el); root.dataset.el = el; }
    const at = { gun: gunSlot, armor: pickSlot, mod: modSlot, n: modN, ...sock }, own = open && !armAll ? slotMenu(open, s, at, esc) : null;
    root.querySelector('.bx-drawer-t').textContent = menuTitle(open, s, at) || st?.t || '';
    root.querySelector('.bx-clear').hidden = !actions || !!own || !CLEARABLE.has(open);
    root.querySelector('.bx-guide-step').hidden = true;
    const from = anchor(); root.querySelectorAll('.gx-view [data-open]').forEach(b => b.classList.toggle('cur', b === from));
    // Armature: sopra i pannelli del Builder, la lista delle tue per lo slot premuto.
    let pk = root.querySelector('.bx-drawer > .gx-pk-host');
    if (!pk) { pk = document.createElement('div'); pk.className = 'gx-pk-host'; root.querySelector('.bx-drawer > .bx-body').before(pk); }
    // Mentre si scrive il nome o le note, la schermata "Equipaggia e salva" non si ridisegna (si perderebbe il cursore).
    const typing = open === 'fine' && pk.contains(document.activeElement) && document.activeElement.matches('input, textarea');
    if (!typing) pk.innerHTML = own ? own : open === 'mod' ? modSheet(s, modSlot, { esc }) : open === 'fine' ? fineSheet(s, { esc, char: fineChar, msg: root.querySelector('#bSaveMsg')?.dataset.said ? root.querySelector('#bSaveMsg').innerHTML : '' }) : open === 'armatura' ? armorPicker(s, pickSlot, { esc }) : open === 'arma' ? armeria(s, gunSlot, { esc }) : open === 'stat' ? statSheet(s, { esc }) : open === 'piano' ? activitySheet(s, { esc, picking: actPick, enc: +(sessionStorage.getItem(`${memo}-enc-${s.more?.activity?.name || ''}`) ?? -1) }) : '';
    const box = root.querySelector('.bx-drawer');
    box.classList.toggle('arm-all', armAll); box.classList.toggle('mn', !!own); box.dataset.k = open;
    if (open) put();
  };
  // La casella che ha aperto il menu: dopo un ridisegno si ritrova per posizione, perché i pulsanti sono nuovi.
  let sock = (() => { try { return JSON.parse(sessionStorage.getItem(`${memo}-sock`)) || {}; } catch { return {}; } })(), from = Number(sessionStorage.getItem(`${memo}-from`) ?? -1);
  const anchor = () => { if (!open) return null; const l = [...root.querySelectorAll('.gx-view [data-open]')]; return l[from]?.dataset.open === open ? l[from] : l.find(b => b.dataset.open === open) || null; };
  const put = () => { const box = root.querySelector('.bx-drawer'); if (open && document.contains(root)) placeMenu(box, armAll ? null : anchor()); };
  const shut = (focus) => { const el = focus && anchor(); open = ''; armAll = false; show(); refresh(); if (el) [...root.querySelectorAll('.gx-view [data-open]')][from]?.focus({ preventScroll: true }); };
  // La schermata intera sta sempre nella finestra: se non c'è posto si rimpicciolisce tutta insieme, invece di sovrapporsi.
  const fit = () => { if (!document.contains(root)) { removeEventListener('resize', fit); removeEventListener('scroll', put); return; }
    root.style.setProperty('--z', Math.max(.6, Math.min(1, (innerHeight - 124) / 770, document.documentElement.clientWidth / 1180)).toFixed(3)); put(); };
  let pickSlot = sessionStorage.getItem(`${memo}-slot`) || 'helmet';
  let gunSlot = sessionStorage.getItem(`${memo}-gun`) || 'kinetic', modN = Number(sessionStorage.getItem(`${memo}-modn`) || 0), armAll = false, actPick = false, fineChar = '', modSlot = sessionStorage.getItem(`${memo}-mod`) || 'helmet';
  let gxSub = sessionStorage.getItem(`${memo}-tab`) || '';
  if (GAME_LOOKS.includes(look)) { root.classList.add('gx', `gx-${look}`); gameTips(root, summary, esc); }
  const fx = ['personaggio', 'modifiche', 'personaggio-braci', 'personaggio-arte', 'modifiche-arte'].includes(look) ? embers(root) : null; // braci: di serie su Personaggio e Modifiche (davanti all'arte), e nelle varianti
  const draw = { guardiano: drawGuardiano, banco: drawBanco, passi: drawPassi }[look] || drawGx;
  const refresh = () => { if (document.contains(root)) draw(summary()); };
  if (GAME_LOOKS.includes(look)) { addEventListener('resize', fit); addEventListener('scroll', put, { passive: true }); fit(); new ResizeObserver(put).observe(root.querySelector('.bx-drawer'));
    // Nel menu, la scheda in fondo segue il pezzo sotto il puntatore (o quello raggiunto con la tastiera).
    const tell = (e) => { const t = e.target.closest?.('.gx-mn-it'), box = t && t.closest('.gx-mn')?.querySelector('[data-mn-info]'); if (box) box.innerHTML = t.querySelector('template').innerHTML; };
    root.addEventListener('pointerover', tell); root.addEventListener('focusin', tell); }
  // Cerca nella rastrelliera: nasconde le armi che non corrispondono e i ripiani rimasti vuoti.
  // Equipaggia e salva: nome e note scrivono nel modulo del Builder.
  root.addEventListener('input', (e) => { const f = root.querySelector('#bSave'); if (!f) return;
    if (e.target.matches?.('[data-fine-name]')) { f.name.value = e.target.value; f.name.dispatchEvent(new Event('input', { bubbles: true })); }
    else if (e.target.matches?.('[data-fine-notes]') && f.notes) f.notes.value = e.target.value; });
  root.addEventListener('input', (e) => { if (!e.target.matches?.('[data-arm-q]')) return; const q = e.target.value.trim().toLowerCase(), box = e.target.closest('.gx-arm');
    box.querySelectorAll('[data-arm-find]').forEach(t => { t.hidden = !!q && !t.dataset.armFind.includes(q); });
    box.querySelectorAll('.gx-arm-shelf').forEach(sh => { sh.hidden = ![...sh.querySelectorAll('[data-arm-find]')].some(t => !t.hidden); }); });
  root.addEventListener('change', (e) => { const p = e.target.closest?.('[data-set-goal-pick]'); if (p?.value) actions?.setGoal?.(...p.value.split(':')); });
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
        else if (k === 'smod-move') actions.fixStatMods('move'); else if (k === 'smod-fill') actions.fixStatMods('fill'); else if (k === 'smod-drop') actions.fixStatMods('drop');
        else if (k === 'fill' || k === 'sync') { a.disabled = true; await actions.fromEquipped(k); }
      } catch (err) { if (msg) msg.textContent = err.message; a.disabled = false; if (a.dataset.was) a.textContent = a.dataset.was; a.dataset.sure = ''; }
      return;
    }
    // Cambio rapido di sottoclasse dal menu sul rombo.
    const sw = e.target.closest('[data-sub-swap]');
    if (sw && actions?.setSub) {
      // Le due icone si scambiano di posto (la scelta vola nel rombo grande, la vecchia nel posto lasciato libero), poi si equipaggia.
      const box = sw.closest('.gx-subsw'), big = box?.querySelector(':scope > .gx-diamond'), cur = summary(), id = sw.dataset.subSwap;
      if (!box || box.classList.contains('swapping')) return;
      const order = [...box.querySelectorAll('[data-sub-swap]')].map(b => b.dataset.subSwap), was = (cur.subs || []).find(o => o.cur)?.id;
      if (was) sessionStorage.setItem(SUBSW_KEY(cur.cls), JSON.stringify(order.map(x => x === id ? was : x)));
      const small = sw.querySelector('.gx-diamond');
      if (!big || !small || matchMedia('(prefers-reduced-motion: reduce)').matches) return actions.setSub(id);
      box.classList.add('swapping');
      const fly = (el, to) => { const a = el.getBoundingClientRect(), b = to.getBoundingClientRect(), c = el.cloneNode(true);
        c.classList.add('gx-subsw-fly'); c.removeAttribute('href'); Object.assign(c.style, { left: a.left + 'px', top: a.top + 'px', width: a.width + 'px', height: a.height + 'px' });
        c.style.setProperty('--el', getComputedStyle(el).getPropertyValue('--el')); document.body.append(c); el.classList.add('hide');
        return c.animate([{ transform: 'none' }, { transform: `translate(${b.left - a.left}px, ${b.top - a.top}px) scale(${b.width / a.width})` }],
          { duration: 380, easing: 'cubic-bezier(.3, .7, .2, 1)', fill: 'forwards' }), c; };
      const go = (cs) => { if (box.dataset.went) return; box.dataset.went = 1; actions.setSub(id); const t0 = Date.now(), done = () => document.contains(box) && Date.now() - t0 < 6000 ? setTimeout(done, 60) : cs.forEach(c => c.remove()); done(); }; // i cloni restano finché arriva la pagina nuova
      const cs = [fly(small, big), fly(big, small)]; setTimeout(() => go(cs), 400); // a tempo, non sull'evento di fine: in una scheda nascosta le animazioni restano ferme
      return;
    }
    // Mod da +10 (Modifiche): il posto apre le sei statistiche, una scelta la mette nel pezzo.
    const sm = e.target.closest('[data-stat-mod]');
    if (sm && actions?.setStatMod) { const [slot, stat] = sm.dataset.statMod.split(':'); return actions.setStatMod(slot, stat === '' ? null : stat); }
    const smo = e.target.closest('[data-smod-open]'), wrap = smo?.parentElement;
    root.querySelectorAll('.gx-smod-wrap.open').forEach(w => { if (w !== wrap) w.classList.remove('open'); });
    if (smo) { wrap.classList.toggle('open'); return; }
    // Scelto il pezzo, il suo menu si chiude: si torna a vedere la build.
    const done = (fn) => { shut(true); return fn(); };
    const plug = e.target.closest('[data-plug-pick]');
    if (plug && actions?.pickPlug) { const { sock: k, old } = sock, h = plug.dataset.plugPick; return done(() => actions.pickPlug(k, h, old)); }
    const setS = e.target.closest('[data-sub-set]');
    if (setS && actions?.setSub) { const id = setS.dataset.subSet; return done(() => actions.setSub(id)); }
    const off = e.target.closest('[data-slot-clear]');
    if (off && actions?.clearSlot) { const [k, sl] = off.dataset.slotClear.split(':'); return done(() => actions.clearSlot(k, sl)); }
    const md = e.target.closest('[data-mod-pick]');
    if (md && actions?.pickMod) { const h = md.dataset.modPick, sl = modSlot, n = modN; return done(() => actions.pickMod(sl, n, h)); }
    const cat = e.target.closest('[data-cat]');
    if (cat) { const [k, id] = cat.dataset.cat.split(':'), b = root.querySelector(`.bx-body [data-pick="${k}"][data-id="${id}"]`); return done(() => b?.click()); }
    const gun = e.target.closest('[data-gun-pick]');
    if (gun && gun.closest('.gx-mn') && actions?.pickGun) { const id = gun.dataset.gunPick; return done(() => actions.pickGun(id)); }
    if (gun && actions?.pickGun) { gun.disabled = true; return actions.pickGun(gun.dataset.gunPick); }
    const piece = e.target.closest('[data-piece]');
    if (piece && actions?.pickPiece) { const { slot, piece: id } = piece.dataset; return piece.closest('.gx-mn') ? done(() => piece.classList.contains('on') || actions.pickPiece(slot, id)) : actions.pickPiece(slot, id); }
    const ps = e.target.closest('[data-pick-slot]');
    if (ps) { pickSlot = ps.dataset.pickSlot; sessionStorage.setItem(`${memo}-slot`, pickSlot); return refresh(); }
    // Scheda dell'attività: scegliere l'attività passa dal Builder; ruolo, richieste e difese premono i pulsanti del suo pannello.
    if (e.target.closest('[data-act-open]')) { actPick = !actPick; if (actPick) loadActs().then(refresh); return refresh(); }
    const ap = e.target.closest('[data-act-pick]');
    if (ap && actions?.setActivity) { actPick = false; return actions.setActivity(ap.dataset.actPick); }
    // Banco delle mod: i pulsanti premono quelli del pannello #bMods del Builder, pezzo per pezzo.
    const mt = e.target.closest('[data-mod-tab]');
    if (mt) { modSlot = mt.dataset.modTab; sessionStorage.setItem(`${memo}-mod`, modSlot); return refresh(); }
    if (e.target.closest('.gx-mn [data-mod-fill]')) return done(() => root.querySelector('#bMods [data-fill]')?.click());
    const host = e.target.closest('.gx-modsheet'), modBox = () => root.querySelector(`#bMods details[data-slot="${modSlot}"]`);
    if (host) { const ad = e.target.closest('[data-mod-add]'), dl = e.target.closest('[data-mod-del]');
      if (ad) { modBox()?.querySelector(`[data-mod="${ad.dataset.modAdd}"]`)?.click(); return; }
      if (dl) { modBox()?.querySelector(`[data-mod-del="${dl.dataset.modDel}"]`)?.click(); return; }
      if (e.target.closest('[data-mod-fill]')) { root.querySelector('#bMods [data-fill]')?.click(); return; } }
    const fc = e.target.closest('[data-fine-char]');
    if (fc) { fineChar = fc.dataset.fineChar; return refresh(); }
    if (e.target.closest('[data-fine-equip]')) { watchEquip(root); const sel = root.querySelector('#bEqChar'); if (sel && fineChar) sel.value = fineChar; root.querySelector('#bEqPlan')?.click();
      setTimeout(() => root.querySelector('#bEqOut')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 300); return; }
    const fs = e.target.closest('[data-fine-save],[data-fine-save-new],[data-fine-copy]');
    if (fs) { const msg = root.querySelector('#bSaveMsg'), was = msg?.innerHTML;
      if (fs.hasAttribute('data-fine-copy')) { root.querySelector('#bCopy')?.click(); setTimeout(() => { fs.textContent = root.querySelector('#bCopy')?.textContent || 'Copia link'; }, 400); return; } else if (fs.hasAttribute('data-fine-save-new')) root.querySelector('#bSaveNew')?.click(); else root.querySelector('#bSave')?.requestSubmit();
      const t0 = Date.now(), wait = () => { if (msg && msg.innerHTML !== was) { msg.dataset.said = '1'; return refresh(); } if (Date.now() - t0 < 4000) setTimeout(wait, 200); else refresh(); }; wait(); return; }
    const en = e.target.closest('[data-enc]');
    if (en) { const k = `${memo}-enc-${en.dataset.encOf}`, i = en.dataset.enc; sessionStorage.getItem(k) === i ? sessionStorage.removeItem(k) : sessionStorage.setItem(k, i); return refresh(); }
    const es = e.target.closest('[data-enc-save],[data-enc-drop]');
    if (es && actions?.saveEnc) { const { encOf, encI, encName } = es.dataset; es.hasAttribute('data-enc-save') ? actions.saveEnc(encOf, encI, encName) : actions.dropEnc(encOf, encI); return refresh(); }
    const el = e.target.closest('[data-enc-load]');
    if (el) { location.hash = `${location.hash.split('?')[0]}?${el.dataset.encLoad}`; return; }
    const ep = e.target.closest('[data-enc-plan]');
    if (ep && actions?.setPlan) { const [u, q] = ep.dataset.encPlan.split(':'); return actions.setPlan(u, q); }
    if (e.target.closest('[data-follow]') && actions?.follow) { actions.follow(); return refresh(); }
    const sg = e.target.closest('[data-set-goal]');
    if (sg && actions?.setGoal) return actions.setGoal(...sg.dataset.setGoal.split(':'));
    const pp = e.target.closest('[data-plan]');
    if (pp) { const [k, v] = pp.dataset.plan.split(':'), sel = k === 'pair' ? '[data-pair]' : `[data-${k}="${v}"]`; root.querySelector(`#bPlan ${sel}`)?.click(); return; }
    // Scheda del personaggio: i pulsanti agiscono sul modulo degli obiettivi del Builder, che resta la fonte di verità.
    const tf = root.querySelector('#bTargets'), fire = () => tf.dispatchEvent(new Event('input', { bubbles: true }));
    const st = e.target.closest('[data-st-step]');
    if (st && tf) { const [i, d] = st.dataset.stStep.split(':').map(Number), inp = tf[`t${i}`], mx = Number(tf[`u${i}`]?.value || 200); inp.value = Math.max(0, Math.min(mx, (Number(inp.value) || 0) + d)); return fire(); }
    const smv = e.target.closest('[data-st-move]');
    if (smv && tf) { const [n, d] = smv.dataset.stMove.split(':'); tf.querySelector(`[data-st-mv="${d}"][data-n="${n}"]`)?.click(); return refresh(); }
    const si = e.target.closest('[data-st-ignore]');
    if (si && tf) { const k = tf[`k${si.dataset.stIgnore}`]; k.checked = !k.checked; return fire(); }
    if (e.target.closest('[data-st-opt]')) { armAll = true; refresh(); root.querySelector('#bOpt')?.click(); setTimeout(() => root.querySelector('#bOptOut')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 300); return; }
    const as = e.target.closest('[data-arm-slot]');
    if (as) { gunSlot = as.dataset.armSlot; sessionStorage.setItem(`${memo}-gun`, gunSlot); return refresh(); }
    if (e.target.closest('[data-arm-all]')) { armAll = !armAll; refresh(); if (armAll) root.querySelector('.bx-drawer > .bx-body')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    const tab = e.target.closest('[data-gx-tab]');
    if (tab) { gxSub = tab.dataset.gxTab; sessionStorage.setItem(`${memo}-tab`, gxSub); return refresh(); }
    const b = e.target.closest('[data-open], [data-close]');
    const gx = GAME_LOOKS.includes(look);
    // Un clic fuori dal menu lo chiude.
    if (!b) { if (gx && open && document.contains(e.target) && !e.target.closest('.bx-drawer')) shut(); return; }
    if (b.closest('.bx-body')) return;
    if (gx) { const ix = [...root.querySelectorAll('.gx-view [data-open]')].indexOf(b), same = ix === from && b.dataset.open === open;
      if (b.hasAttribute('data-close') || same) return shut(true);
      from = ix; armAll = false; sessionStorage.setItem(`${memo}-from`, ix);
      if (b.dataset.sock != null) { sock = { sock: b.dataset.sock, old: b.dataset.old || '' }; sessionStorage.setItem(`${memo}-sock`, JSON.stringify(sock)); }
      if (open === b.dataset.open) open = ''; }
    const was = open, otherSlot = (b.dataset.slot && b.dataset.slot !== pickSlot) || (b.dataset.gunSlot && b.dataset.gunSlot !== gunSlot) || (b.dataset.modSlot && b.dataset.modSlot !== modSlot);
    if (b.dataset.modN) { modN = Number(b.dataset.modN); sessionStorage.setItem(`${memo}-modn`, modN); }
    if (b.dataset.modSlot) { modSlot = b.dataset.modSlot; sessionStorage.setItem(`${memo}-mod`, modSlot); }
    if (b.dataset.gunSlot) { gunSlot = b.dataset.gunSlot; sessionStorage.setItem(`${memo}-gun`, gunSlot); }
    if (b.dataset.slot) { pickSlot = b.dataset.slot; sessionStorage.setItem(`${memo}-slot`, pickSlot); }
    open = b.hasAttribute('data-close') || (drawer && b.dataset.open === open && !otherSlot) ? '' : b.dataset.open;
    show(); refresh();
    if (!drawer && open !== was) window.scrollTo({ top: 0 });
    if (drawer && open) root.querySelector('.bx-drawer').scrollTop = 0;
  });
  const esc0 = (e) => { if (!document.contains(root)) return document.removeEventListener('keydown', esc0); if (e.key === 'Escape' && drawer && open) { if (GAME_LOOKS.includes(look)) return shut(true); open = ''; show(); refresh(); return; }
    // Schermate del gioco, a cassetto chiuso: Esc torna al personaggio, E va alle modifiche (come i tasti indicati sui bordi).
    if (open || !GAME_LOOKS.includes(look) || e.target.closest?.('input, textarea, select') || e.ctrlKey || e.metaKey || e.altKey) return;
    const edge = e.key === 'Escape' ? root.querySelector('.gx-edge.left') : /^e$/i.test(e.key) && look.startsWith('personaggio') ? root.querySelector('.gx-edge.right') : null;
    if (edge) { location.hash = edge.getAttribute('href'); return; }
    // Gli altri tasti scritti in basso premono il loro pulsante; Q ed E, nelle Modifiche, cambiano scheda.
    if (e.repeat) return;
    const k = e.key.toLowerCase(), act = { z: 'undo', y: 'redo', f: 'fill', r: 'random', delete: 'clear-all' }[k];
    const btn = act ? root.querySelector(`.gx-keys [data-act="${act}"]`) : k === 's' ? root.querySelector('.gx-keys [data-open="fine"]') : k === 'q' ? root.querySelector('[data-gx-tab="armatura"]') : k === 'e' ? root.querySelector('[data-gx-tab="manufatto"]') : null;
    if (btn && !btn.disabled) { e.preventDefault(); btn.click(); } };
  document.addEventListener('keydown', esc0);
  show(); refresh();
  return { refresh };
}
