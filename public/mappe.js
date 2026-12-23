import { director } from './direttore.js';

// Mappe delle destinazioni: zoom, filtri, ricerca, "già trovato" ed editor dei punti (mappe-editor.js, solo in locale).
const COLORS = ['#ffd166', '#7bd88f', '#ef7fb5', '#5ec8f2', '#ff9f5a', '#b99aff', '#f25f5c', '#c7f464'];
const BNET = 'https://www.bungie.net';
// Icona di ogni gruppo (public/icone-mappa). "bare": senza rombo, come nel gioco.
// Raccolte di una sola destinazione: Bungie non dà icone, sono disegnate per BlueGhost (icone-mappa/LEGGIMI.md).
const CHECKLISTS = { 2568476210: 'exo', 817948795: 'pinguino', 1885088224: 'frammento', 1856270404: 'spettro', 1912364094: 'coniglio', 3089927156: 'oscurita', 3373333905: 'falena', 703136805: 'ripetitore', 1793940260: 'statuetta', 2844537300: 'cripto', 3048564473: 'visione', 3430812784: 'geometria', 626486626: 'piuma', 2526495740: 'urna', 1062690000: 'forziere', 2609997025: 'uovo', 2726513366: 'gatto', 1297424116: 'osso' };
const LISTS = [[/^l3142056444$/, 'settore', true], [/^l1697465175$/, 'forziere', true], [/^viaggi$/, 'viaggio', true], [/^eventi$/, 'evento'], [/^x-/, 'altro']];
const BARE = new Set(['settore', 'forziere', 'viaggio']);
const ACTS = { Assalto: 'assalto', Incursione: 'incursione', Segreta: 'segreta', 'Missione esotica': 'missione' };
function iconOf(g, i) {
  if (i?.ic) return [i.ic, BARE.has(i.ic)];
  if (g.id === 'attivita') return [ACTS[i?.kind] || (i ? 'caccia' : 'assalto')];
  if (CHECKLISTS[g.id.slice(1)]) return [CHECKLISTS[g.id.slice(1)]];
  const known = LISTS.find(([re]) => re.test(g.id));
  if (known) return [known[1], known[2]];
  return [/spettr/i.test(g.label) ? 'spettro' : /gatt/i.test(g.label) ? 'gatto' : /ricord|memori/i.test(g.label) ? 'ricordo' : g.id === 'venditori' ? 'altro' : 'collezionabile'];
}
const picture = ({ i, g }) => i.icon ? `<img src="${BNET}${i.icon}" alt="" draggable="false">` : icon(iconOf(g, i)[0]);
const icon = (name) => `<span class="mic" style="--i:url(/icone-mappa/${name}.svg)"></span>`;
const HIDDEN = 'bg-map-hidden';
const hiddenGroups = () => { try { return new Set(JSON.parse(localStorage.getItem(HIDDEN)) || []); } catch { return new Set(); } };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// Dalle attività messe a mano ricava come passare dalle coordinate di Bungie a quelle dell'immagine (scala e spostamento).
export function fitActivities(items) {
  const ref = items.filter(i => i.mine && i.g); // quelle del gioco hanno scarti diversi: non valgono come riferimento
  if (ref.length < 2) return null;
  const mean = (f) => ref.reduce((a, r) => a + f(r), 0) / ref.length;
  const gx = mean(r => r.g[0]), gy = mean(r => r.g[1]), px = mean(r => r.at[0]), py = mean(r => r.at[1]);
  let num = 0, den = 0;
  for (const r of ref) {
    num += (r.g[0] - gx) * (r.at[0] - px) + (r.g[1] - gy) * (r.at[1] - py);
    den += (r.g[0] - gx) ** 2 + (r.g[1] - gy) ** 2;
  }
  const k = num / den;
  if (!(k > 0.2 && k < 10)) return null; // punti troppo vicini o messi al contrario
  return (g) => [Math.round(px + (g[0] - gx) * k), Math.round(py + (g[1] - gy) * k)];
}

export function createMaps({ $app, api, esc, loggedIn, found }) {
  // look: una delle proposte di mappe-idee.css (olo, atlante, direttore); vuoto è la pagina di sempre.
  async function viewMap(id, look = '') {
    const [m, done] = await Promise.all([api(`maps/${id}`), found()]);
    if (!m.image) { $app.innerHTML = '<p><a href="#/mappe">← Direttore</a></p><div class="empty">Manca l\'immagine di questa mappa: va estratta dal gioco.</div>'; return; }
    const hidden = hiddenGroups();
    let edit = null, current = null, onlyMissing = false, k = 1, x = 0, y = 0;
    const LOOKS = { olo: 'mx-olo', atlante: 'mx-atl', direttore: 'mx-dir' };
    const placed = m.groups.reduce((n, g) => n + g.items.filter(i => i.at).length, 0);
    const got = done ? m.groups.reduce((n, g) => n + g.items.filter(i => done[i.key]).length, 0) : 0;
    const count = (re) => m.groups.filter(g => re.test(g.id)).reduce((n, g) => n + g.items.length, 0);
    const stats = [[placed, 'punti sulla mappa'], [count(/^l1697465175$/), 'forzieri'], [count(/^l3142056444$/), 'settori perduti'], [count(/^eventi$/), 'eventi'], ...(done ? [[got, 'già trovati']] : [])].filter(([n]) => n);
    const back = '<a class="mx-back" href="#/mappe"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 12h14M13 6l6 6-6 6"/></svg>Direttore</a>';
    const head = LOOKS[look] ? `<header class="mx-head">${look === 'direttore' ? '' : back}<small>${esc(m.body || 'Destinazione')}</small><h1 class="${m.name.length > 12 ? 'long' : ''}">${esc(m.name)}</h1>
      <p class="mx-stats">${stats.map(([n, l]) => `<span><b>${n}</b> ${l}</span>`).join('')}</p></header>` : `<p><a href="#/mappe">← Direttore</a></p><h1 class="page-title">${esc(m.name)}</h1>`;
    $app.innerHTML = `${LOOKS[look] ? `<div class="mx ${LOOKS[look]}">${look === 'direttore' ? back : ''}${look === 'atlante' ? head : ''}` : head}
      <div class="map-wrap"><div class="map-view" id="mView" tabindex="0" role="region" aria-label="Mappa di ${esc(m.name)}: trascina o usa le frecce per spostarti, rotella o + e − per lo zoom">
          <div class="map-world" id="mWorld" style="width:${m.w}px;height:${m.h}px"><img src="${m.image}" alt="" draggable="false"><div id="mMarks"></div></div>
          <div class="map-zoom"><button type="button" class="btn-sm" data-z="1.4" aria-label="Ingrandisci">+</button><button type="button" class="btn-sm" data-z="0.714" aria-label="Riduci">−</button><button type="button" class="btn-sm" id="mFit">Tutta</button></div>
          <div class="map-info" id="mInfo" hidden></div></div>
        <aside class="map-side"><input type="search" id="mFind" placeholder="Cerca un punto" aria-label="Cerca un punto">
          ${m.canEdit ? '<button type="button" class="btn-sm" id="mEdit" aria-pressed="false">Modifica i punti</button>' : ''}
          ${done ? '<label class="check"><input type="checkbox" id="mMissing"> Solo quelli che mi mancano</label>' : loggedIn() ? '' : '<p class="muted"><a href="#/me">Accedi con Bungie</a> per vedere cosa hai già trovato.</p>'}
          <div id="mTools"></div><div id="mGroups"></div></aside></div>${LOOKS[look] ? `${look === 'atlante' ? '' : head}</div>` : ''}`;
    const el = (i) => document.getElementById(i), view = el('mView'), world = el('mWorld');
    if (look === 'direttore' || look === 'atlante') { // un elenco aperto alla volta, e il nome del gruppo al passaggio
      el('mGroups').addEventListener('toggle', (e) => { if (e.target.open) document.querySelectorAll('#mGroups details[open]').forEach(d => d !== e.target && (d.open = false)); }, true);
      if (look === 'direttore') { const tip = Object.assign(document.createElement('span'), { className: 'mx-tip', hidden: true }); el('mGroups').after(tip);
      el('mGroups').addEventListener('pointerover', (e) => { const s = e.target.closest('summary'); tip.hidden = !s || s.parentElement.open; if (s) { tip.textContent = s.parentElement.querySelector('ul').dataset.label; const r = s.getBoundingClientRect(); tip.style.top = r.top + r.height / 2 - tip.parentElement.getBoundingClientRect().top - 14 + 'px'; } });
      el('mGroups').addEventListener('pointerleave', () => { tip.hidden = true; }); }
    }
    const items = () => m.groups.flatMap((g, n) => g.items.map(i => ({ i, g, color: COLORS[n % COLORS.length] })));
    const byKey = (key) => items().find(o => o.i.key === key);

    // ----- vista -----
    let fitted = ''; // vista intera: se la finestra cambia misura e nessuno ha mosso la mappa, si riadatta
    const whole = () => Math.min(view.clientWidth / m.w, view.clientHeight / m.h, 1);
    const apply = () => {
      const mx = view.clientWidth / 2, my = view.clientHeight / 2; // il centro della finestra resta sempre sulla mappa
      x = clamp(x, mx - m.w * k, mx); y = clamp(y, my - m.h * k, my);
      world.style.transform = `translate(${x}px, ${y}px) scale(${k})`;
      world.style.setProperty('--inv', 1 / k);
      world.classList.toggle('far', k < .22);
    };
    const zoom = (f, cx = view.clientWidth / 2, cy = view.clientHeight / 2) => {
      const n = clamp(k * f, whole() * .9, 3);
      x = cx - (cx - x) * n / k; y = cy - (cy - y) * n / k; k = n;
      apply();
    };
    const fit = () => { k = whole(); x = (view.clientWidth - m.w * k) / 2; y = (view.clientHeight - m.h * k) / 2; apply(); fitted = [k, x, y].join(); };
    const goTo = (at) => { k = Math.max(k, .8); x = view.clientWidth / 2 - at[0] * k; y = view.clientHeight / 2 - at[1] * k; apply(); };

    // ----- punti ed elenco -----
    const guess = () => fitActivities(m.groups.find(g => g.id === 'attivita')?.items || []);
    const sel = () => edit ? edit.current : current;
    const drawMarks = () => {
      const f = guess();
      el('mMarks').innerHTML = items().filter(o => !hidden.has(o.g.id) && !(onlyMissing && done?.[o.i.key])).map(o => {
        const at = o.i.at || (f && o.i.g && f(o.i.g)), guess = !o.i.at || o.i.guess;
        if (!at || at[0] < 0 || at[1] < 0 || at[0] > m.w || at[1] > m.h) return '';
        const zone = o.g.id === 'zone' && !(o.i.ic && o.i.ic !== 'testo') && !o.i.icon, [, bare] = zone ? [] : iconOf(o.g, o.i);
        const face = zone ? esc(o.i.name) : picture(o) + (o.i.label ? `<em>${esc(o.i.name)}</em>` : '');
        return `<button type="button" class="mk ${zone ? 'mk-zone' : 'mk-ic'} ${bare || (o.i.icon && o.g.id === 'venditori') ? 'bare' : ''} ${o.g.id === 'eventi' ? 'low' : ''} ${done?.[o.i.key] ? 'got' : ''} ${guess ? 'guess' : ''} ${sel() === o.i.key ? 'cur' : ''}" data-k="${esc(o.i.key)}" style="left:${at[0]}px;top:${at[1]}px;--c:${o.color}" title="${esc(o.i.name)}" aria-label="${esc(o.i.name)}">${face}</button>`;
      }).join('');
    };
    const drawGroups = () => {
      const q = el('mFind').value.trim().toLowerCase();
      const open = new Set([...document.querySelectorAll('#mGroups details[open]')].map(d => d.dataset.g));
      el('mGroups').innerHTML = m.groups.map(g => {
        const list = g.items.filter(i => !q || i.name.toLowerCase().includes(q));
        if (q && !list.length) return '';
        const placed = g.items.filter(i => i.at).length, got = done ? g.items.filter(i => done[i.key]).length : 0;
        return `<details data-g="${esc(g.id)}" ${q || open.has(g.id) ? 'open' : ''}><summary><input type="checkbox" data-show="${esc(g.id)}" ${hidden.has(g.id) ? '' : 'checked'} aria-label="Mostra ${esc(g.label)}"> ${g.id === 'zone' ? '' : g.id === 'venditori' || g.id.startsWith('x-') ? picture({ i: g.items[0], g }) : icon(iconOf(g)[0])} ${esc(g.label)}
          <small class="muted">${placed < g.items.length ? `${placed} di ${g.items.length} sulla mappa` : g.items.length}${got ? ` · trovati ${got}` : ''}</small></summary>
          <ul data-label="${esc(g.label)}">${list.map(i => `<li class="${sel() === i.key ? 'cur' : ''}"><button type="button" data-item="${esc(i.key)}" ${i.at || edit ? '' : 'disabled'}>${done?.[i.key] ? '✓ ' : ''}${esc(i.name)}</button>${edit && i.at ? ` <button type="button" class="btn-sm" data-del="${esc(i.key)}" aria-label="Togli ${esc(i.name)} dalla mappa">×</button>` : ''}</li>`).join('')}</ul></details>`;
      }).join('') || '<p class="muted">Nessun punto con questo nome.</p>';
    };
    const showInfo = (key) => {
      const o = key && byKey(key), box = el('mInfo');
      box.hidden = !o;
      if (o) box.innerHTML = `<b>${esc(o.i.name)}</b> <small class="muted">${esc(o.i.kind || o.g.label)}</small>${done?.[key] ? ' <span class="tag ok">già trovato</span>' : ''}${o.i.at && !o.i.guess ? '' : '<br><small class="muted">Posizione stimata: può essere spostata di un po\'</small>'}${o.i.note ? `<p class="map-note">${esc(o.i.note)}</p>` : ''}${o.i.link ? `<br><a href="${o.i.link}">Apri la scheda</a>` : ''}`;
    };
    const redraw = () => {
      const key = document.activeElement?.closest('.mk')?.dataset.k; // ridisegnare non fa perdere il punto scelto con la tastiera
      drawMarks(); drawGroups();
      if (key) [...document.querySelectorAll('#mMarks .mk')].find(b => b.dataset.k === key)?.focus({ preventScroll: true });
    };
    const showGroup = (g) => { if (hidden.delete(g)) localStorage.setItem(HIDDEN, JSON.stringify([...hidden])); };

    // ----- comandi: trascinamento, pizzico, rotella, tastiera -----
    const pts = new Map();
    let moved = 0, drag = null; // drag: il punto che si sta trascinando nell'editor
    const local = (e) => { const r = view.getBoundingClientRect(); return [e.clientX - r.left - view.clientLeft, e.clientY - r.top - view.clientTop]; };
    const toMap = (e) => { const [cx, cy] = local(e), at = [(cx - x) / k, (cy - y) / k]; return at[0] >= 0 && at[1] >= 0 && at[0] <= m.w && at[1] <= m.h ? at : null; };
    view.onpointerdown = (e) => {
      if (e.button || e.target.closest('.map-zoom, .map-info')) return;
      if (!pts.size) { moved = 0; drag = edit && e.target.closest('.mk'); } else drag = null;
      pts.set(e.pointerId, local(e));
    };
    view.onpointermove = (e) => {
      const old = pts.get(e.pointerId);
      if (!old) return;
      const now = local(e), other = [...pts].find(([i]) => i !== e.pointerId)?.[1];
      moved += Math.hypot(now[0] - old[0], now[1] - old[1]);
      if (moved > 5 && !view.hasPointerCapture(e.pointerId)) view.setPointerCapture(e.pointerId);
      if (other) {
        const d0 = Math.hypot(old[0] - other[0], old[1] - other[1]), d1 = Math.hypot(now[0] - other[0], now[1] - other[1]);
        if (d0 > 10) zoom(d1 / d0, (now[0] + other[0]) / 2, (now[1] + other[1]) / 2);
      } else if (drag && moved > 5) {
        const at = toMap(e);
        if (at) { drag.at = at; drag.style.left = `${at[0]}px`; drag.style.top = `${at[1]}px`; }
      } else if (moved > 5) { x += now[0] - old[0]; y += now[1] - old[1]; apply(); }
      pts.set(e.pointerId, now);
    };
    view.onpointerup = view.onpointercancel = view.onpointerleave = (e) => { if (e.type !== 'pointerleave' || !view.hasPointerCapture(e.pointerId)) {
      pts.delete(e.pointerId);
      if (drag?.at && moved > 5) edit?.move(drag.dataset.k, drag.at);
      drag = null;
    } };
    view.onclick = (e) => {
      if (e.target.closest('.map-zoom, .map-info')) return;
      if (moved > 5) { moved = 0; return; }
      const key = e.target.closest('.mk')?.dataset.k;
      if (edit) edit.click(key, toMap(e)); else showInfo(key);
    };
    view.addEventListener('wheel', (e) => { e.preventDefault(); zoom(Math.exp(-clamp(e.deltaY, -200, 200) * .0018), ...local(e)); }, { passive: false });
    view.onkeydown = (e) => {
      if (e.target !== view) return;
      const s = { ArrowLeft: [80, 0], ArrowRight: [-80, 0], ArrowUp: [0, 80], ArrowDown: [0, -80] }[e.key];
      if (s) { x += s[0]; y += s[1]; apply(); } else if (e.key === '+') zoom(1.4); else if (e.key === '-') zoom(.714); else return;
      e.preventDefault();
    };
    view.querySelectorAll('[data-z]').forEach(b => { b.onclick = () => zoom(Number(b.dataset.z)); });
    el('mFit').onclick = fit;
    el('mFind').oninput = drawGroups;
    if (el('mMissing')) el('mMissing').onchange = (e) => { onlyMissing = e.target.checked; drawMarks(); };
    if (el('mEdit')) el('mEdit').onclick = async () => {
      showInfo(null);
      if (edit) { edit.close(); edit = null; } else {
        const { createEditor } = await import('./mappe-editor.js');
        edit = { current: null }; // il primo disegno avviene mentre l'editor nasce
        edit = createEditor({ m, id, api, esc, el, view, picture, byKey, redraw, toMap, scale: () => k, show: showGroup, goTo });
      }
      el('mEdit').textContent = edit ? 'Fine modifiche' : 'Modifica i punti';
      el('mEdit').setAttribute('aria-pressed', !!edit);
      view.classList.toggle('editing', !!edit);
      redraw();
    };
    el('mGroups').onclick = (e) => {
      const show = e.target.closest('[data-show]'), item = e.target.closest('[data-item]'), del = e.target.closest('[data-del]');
      if (show) {
        if (show.checked) hidden.delete(show.dataset.show); else hidden.add(show.dataset.show);
        localStorage.setItem(HIDDEN, JSON.stringify([...hidden]));
        drawMarks();
      } else if (del) edit?.remove(del.dataset.del);
      else if (item) {
        const o = byKey(item.dataset.item);
        if (edit) { edit.pick(o.i.key); return; }
        current = o.i.key;
        showGroup(o.g.id);
        redraw();
        if (o.i.at) { goTo(o.i.at); showInfo(o.i.key); }
      }
    };
    const ro = new ResizeObserver(() => { if (!view.isConnected) ro.disconnect(); else if (fitted === [k, x, y].join()) fit(); else apply(); });
    ro.observe(view);
    fit(); redraw();
  }
  return { view: (id, look = 'direttore') => id ? viewMap(id, look) : director({ $app, api, esc, found }) };
}
