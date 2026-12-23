import { director } from './direttore.js';

// Mappe delle destinazioni: zoom, filtri, ricerca, "già trovato" ed editor dei punti (solo in locale).
const COLORS = ['#ffd166', '#7bd88f', '#ef7fb5', '#5ec8f2', '#ff9f5a', '#b99aff', '#f25f5c', '#c7f464'];
const BNET = 'https://www.bungie.net';
// Icona di ogni gruppo (public/icone-mappa). "bare": senza rombo, come nel gioco.
const LISTS = [[/^l3142056444$/, 'settore', true], [/^l1697465175$/, 'forziere', true], [/^viaggi$/, 'viaggio', true], [/^(eventi|x-evento)$/, 'evento'], [/^x-viaggio$/, 'viaggio', true], [/^x-/, 'altro']];
const ACTS = { Assalto: 'assalto', Incursione: 'incursione', Segreta: 'segreta', 'Missione esotica': 'missione' };
function iconOf(g, i) {
  if (g.id === 'attivita') return [ACTS[i?.kind] || (i ? 'caccia' : 'assalto')];
  const known = LISTS.find(([re]) => re.test(g.id));
  if (known) return [known[1], known[2]];
  return [/spettr/i.test(g.label) ? 'spettro' : /gatt/i.test(g.label) ? 'gatto' : /ricord|memori/i.test(g.label) ? 'ricordo' : g.id === 'venditori' ? 'altro' : 'collezionabile'];
}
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
  async function viewMap(id) {
    const [m, done] = await Promise.all([api(`maps/${id}`), found()]);
    if (!m.image) { $app.innerHTML = '<p><a href="#/mappe">← Direttore</a></p><div class="empty">Manca l\'immagine di questa mappa: va estratta dal gioco.</div>'; return; }
    const hidden = hiddenGroups();
    let edit = false, current = null, onlyMissing = false, busy = false, k = 1, x = 0, y = 0;
    $app.innerHTML = `<p><a href="#/mappe">← Direttore</a></p><h1 class="page-title">${esc(m.name)}</h1>
      <div class="map-wrap"><div class="map-view" id="mView" tabindex="0" role="region" aria-label="Mappa di ${esc(m.name)}: trascina o usa le frecce per spostarti, rotella o + e − per lo zoom">
          <div class="map-world" id="mWorld" style="width:${m.w}px;height:${m.h}px"><img src="${m.image}" alt="" draggable="false"><div id="mMarks"></div></div>
          <div class="map-zoom"><button type="button" class="btn-sm" data-z="1.4" aria-label="Ingrandisci">+</button><button type="button" class="btn-sm" data-z="0.714" aria-label="Riduci">−</button><button type="button" class="btn-sm" id="mFit">Tutta</button></div>
          <div class="map-info" id="mInfo" hidden></div></div>
        <aside class="map-side"><input type="search" id="mFind" placeholder="Cerca un punto" aria-label="Cerca un punto">
          ${m.canEdit ? '<button type="button" class="btn-sm" id="mEdit" aria-pressed="false">Modifica i punti</button>' : ''}
          ${done ? '<label class="check"><input type="checkbox" id="mMissing"> Solo quelli che mi mancano</label>' : loggedIn() ? '' : '<p class="muted"><a href="#/me">Accedi con Bungie</a> per vedere cosa hai già trovato.</p>'}
          <div id="mHelp" aria-live="polite"></div><div id="mGroups"></div></aside></div>`;
    const el = (i) => document.getElementById(i), view = el('mView'), world = el('mWorld');
    const items = () => m.groups.flatMap((g, n) => g.items.map(i => ({ i, g, color: COLORS[n % COLORS.length] })));
    const byKey = (key) => items().find(o => o.i.key === key);

    // ----- vista -----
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
    const fit = () => { k = whole(); x = (view.clientWidth - m.w * k) / 2; y = (view.clientHeight - m.h * k) / 2; apply(); };
    const goTo = (at) => { k = Math.max(k, .8); x = view.clientWidth / 2 - at[0] * k; y = view.clientHeight / 2 - at[1] * k; apply(); };

    // ----- punti ed elenco -----
    const guess = () => fitActivities(m.groups.find(g => g.id === 'attivita')?.items || []);
    const drawMarks = () => {
      const f = guess();
      el('mMarks').innerHTML = items().filter(o => !hidden.has(o.g.id) && !(onlyMissing && done?.[o.i.key])).map(o => {
        const at = o.i.at || (f && o.i.g && f(o.i.g)), guess = !o.i.at || o.i.guess;
        if (!at || at[0] < 0 || at[1] < 0 || at[0] > m.w || at[1] > m.h) return '';
        const zone = o.g.id === 'zone', [ic, bare] = zone ? [] : iconOf(o.g, o.i);
        const face = zone ? esc(o.i.name) : o.i.icon ? `<img src="${BNET}${o.i.icon}" alt="" draggable="false">` : icon(ic) + (o.g.id === 'viaggi' ? `<em>${esc(o.i.name)}</em>` : '');
        return `<button type="button" class="mk ${zone ? 'mk-zone' : 'mk-ic'} ${bare || o.i.icon ? 'bare' : ''} ${o.g.id === 'eventi' ? 'low' : ''} ${done?.[o.i.key] ? 'got' : ''} ${guess ? 'guess' : ''} ${current === o.i.key ? 'cur' : ''}" data-k="${esc(o.i.key)}" style="left:${at[0]}px;top:${at[1]}px;--c:${o.color}" title="${esc(o.i.name)}" aria-label="${esc(o.i.name)}">${face}</button>`;
      }).join('');
    };
    const drawGroups = () => {
      const q = el('mFind').value.trim().toLowerCase();
      const open = new Set([...document.querySelectorAll('#mGroups details[open]')].map(d => d.dataset.g));
      el('mGroups').innerHTML = m.groups.map(g => {
        const list = g.items.filter(i => !q || i.name.toLowerCase().includes(q));
        if (q && !list.length) return '';
        const placed = g.items.filter(i => i.at).length, got = done ? g.items.filter(i => done[i.key]).length : 0;
        return `<details data-g="${esc(g.id)}" ${q || open.has(g.id) ? 'open' : ''}><summary><input type="checkbox" data-show="${esc(g.id)}" ${hidden.has(g.id) ? '' : 'checked'} aria-label="Mostra ${esc(g.label)}"> ${g.id === 'zone' ? '' : g.items[0]?.icon && g.id === 'venditori' ? `<img src="${BNET}${g.items[0].icon}" alt="">` : icon(iconOf(g)[0])} ${esc(g.label)}
          <small class="muted">${placed < g.items.length ? `${placed} di ${g.items.length} sulla mappa` : g.items.length}${got ? ` · trovati ${got}` : ''}</small></summary>
          <ul>${list.map(i => `<li class="${current === i.key ? 'cur' : ''}"><button type="button" data-item="${esc(i.key)}" ${i.at || edit ? '' : 'disabled'}>${done?.[i.key] ? '✓ ' : ''}${esc(i.name)}</button>${edit && (i.mine || i.key.startsWith('x:')) ? ` <button type="button" class="btn-sm" data-del="${esc(i.key)}" aria-label="Togli ${esc(i.name)} dalla mappa">×</button>` : ''}</li>`).join('')}</ul></details>`;
      }).join('') || '<p class="muted">Nessun punto con questo nome.</p>';
    };
    const showInfo = (key) => {
      const o = key && byKey(key), box = el('mInfo');
      box.hidden = !o;
      if (o) box.innerHTML = `<b>${esc(o.i.name)}</b> <small class="muted">${esc(o.i.kind || o.g.label)}</small>${done?.[key] ? ' <span class="tag ok">già trovato</span>' : ''}${o.i.at && !o.i.guess ? '' : '<br><small class="muted">Posizione stimata: può essere spostata di un po\'</small>'}${o.i.link ? `<br><a href="${o.i.link}">Apri la scheda</a>` : ''}`;
    };
    const help = (err = '') => {
      const o = current && byKey(current), kind = el('mNew')?.kind.value; // il tipo scelto resta per il punto dopo
      el('mHelp').innerHTML = !edit ? '' : `${err ? `<div class="error">${esc(err)}</div>` : ''}<p>${o ? `Clicca sulla mappa dove si trova <b>${esc(o.i.name)}</b>. Poi passo alla voce dopo.` : 'Scegli una voce dall\'elenco, poi clicca sulla mappa.'}</p>
        <form id="mNew" class="map-new"><input name="name" maxlength="80" placeholder="Oppure scrivi un punto nuovo" aria-label="Nome del punto nuovo"><select name="kind" aria-label="Tipo">${Object.entries(m.kinds).map(([v, l]) => `<option value="${v}" ${v === kind ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select><small class="muted">Con un nome scritto qui, il clic sulla mappa crea quel punto.</small></form>
        ${m.needs ? '<p class="muted">Qui il gioco dà solo le distanze tra i punti: metti al posto giusto due forzieri o settori perduti lontani tra loro, e il sito calcola tutti gli altri.</p>' : ''}
        ${m.groups.some(g => g.id === 'attivita' && g.items.length > 2) && !guess() ? '<p class="muted">Se metti a mano due attività lontane tra loro, il sito stima da solo la posizione delle altre.</p>' : ''}`;
      if (edit) el('mNew').onsubmit = (e) => e.preventDefault();
    };
    const redraw = (err) => { drawMarks(); drawGroups(); help(err); };

    // ----- editor -----
    const save = async (body) => {
      const res = await fetch(`/api/maps/${id}/points`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const out = await res.json();
      if (!res.ok) throw new Error(out.error);
      return out;
    };
    const newName = () => el('mNew')?.name.value.trim();
    const reload = async () => { const n = await api(`maps/${id}`); m.groups = n.groups; m.needs = n.needs; };
    // Una modifica alla volta: un secondo clic durante il salvataggio non fa niente.
    const once = async (job) => {
      if (busy) return;
      busy = true;
      let err = '';
      try { await job(); } catch (e) { err = e.message; }
      busy = false;
      if (view.isConnected) redraw(err);
    };
    const place = (at) => once(async () => {
      const name = newName();
      if (name) { await save({ name, kind: el('mNew').elements.kind.value, at }); await reload(); return; }
      const o = byKey(current);
      await save({ key: current, at });
      o.i.at = at; o.i.guess = false; // vale per scegliere la voce dopo: l'elenco vero arriva con reload
      const rest = o.g.items.slice(o.g.items.indexOf(o.i) + 1);
      current = (rest.find(i => !i.at || i.guess) || o.g.items.find(i => !i.at || i.guess))?.key || null;
      await reload();
    });

    // ----- comandi: trascinamento, pizzico, rotella, tastiera -----
    const pts = new Map();
    let moved = 0;
    const local = (e) => { const r = view.getBoundingClientRect(); return [e.clientX - r.left - view.clientLeft, e.clientY - r.top - view.clientTop]; };
    view.onpointerdown = (e) => {
      if (e.button || e.target.closest('.map-zoom, .map-info')) return;
      if (!pts.size) moved = 0;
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
      } else if (moved > 5) { x += now[0] - old[0]; y += now[1] - old[1]; apply(); }
      pts.set(e.pointerId, now);
    };
    view.onpointerup = view.onpointercancel = view.onpointerleave = (e) => { if (e.type !== 'pointerleave' || !view.hasPointerCapture(e.pointerId)) pts.delete(e.pointerId); };
    view.onclick = (e) => {
      if (e.target.closest('.map-zoom, .map-info')) return;
      if (moved > 5) { moved = 0; return; }
      const key = e.target.closest('.mk')?.dataset.k;
      if (!edit) { showInfo(key); return; }
      if (current || newName()) {
        const [cx, cy] = local(e), at = [(cx - x) / k, (cy - y) / k];
        if (at[0] >= 0 && at[1] >= 0 && at[0] <= m.w && at[1] <= m.h) place(at);
      } else if (key) { current = key; redraw(); }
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
    if (el('mEdit')) el('mEdit').onclick = () => {
      edit = !edit; current = null;
      el('mEdit').textContent = edit ? 'Fine modifiche' : 'Modifica i punti';
      el('mEdit').setAttribute('aria-pressed', edit);
      view.classList.toggle('editing', edit);
      showInfo(null); redraw();
    };
    el('mGroups').onclick = (e) => {
      const show = e.target.closest('[data-show]'), item = e.target.closest('[data-item]'), del = e.target.closest('[data-del]');
      if (show) {
        if (show.checked) hidden.delete(show.dataset.show); else hidden.add(show.dataset.show);
        localStorage.setItem(HIDDEN, JSON.stringify([...hidden]));
        drawMarks();
      } else if (del) once(async () => { await save({ key: del.dataset.del, at: null }); await reload(); });
      else if (item) {
        const o = byKey(item.dataset.item);
        if (edit) current = o.i.key;
        if (hidden.delete(o.g.id)) localStorage.setItem(HIDDEN, JSON.stringify([...hidden]));
        redraw();
        if (o.i.at) { goTo(o.i.at); if (!edit) showInfo(o.i.key); }
      }
    };
    const ro = new ResizeObserver(() => { if (view.isConnected) apply(); else ro.disconnect(); });
    ro.observe(view);
    fit(); redraw();
  }
  return { view: (id) => id ? viewMap(id) : director({ $app, api, esc, found }) };
}
