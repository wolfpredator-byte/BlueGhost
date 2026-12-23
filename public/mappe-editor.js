// Editor dei punti di una mappa: si carica solo sul computer dove gira il sito. Online le mappe si possono solo guardare.
// Si prende un'icona dalla tavolozza, si mette sulla mappa, si scrive il nome. Ogni modifica è salvata subito in content/map-points.json.
export function createEditor({ m, id, api, esc, el, view, picture, byKey, redraw, toMap, scale, show, goTo }) {
  let tool = null, sel = null, swap = false, err = '', find = '', jobs = Promise.resolve();
  const icons = m.palette.flatMap(s => s.icons), path = `/api/maps/${id}/points`;
  const post = async (body) => {
    const res = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const out = await res.json();
    if (!res.ok) throw new Error(out.error);
    return out;
  };
  // Le modifiche si fanno in fila: scrivere un nome e cliccare subito dopo sulla mappa salva tutte e due le cose.
  const run = (job, { form = true } = {}) => jobs = jobs.then(async () => {
    err = '';
    try { await job(); const n = await api(`maps/${id}`); m.groups = n.groups; m.needs = n.needs; m.clean = n.clean; } catch (e) { err = e.message; }
    if (!view.isConnected) return;
    redraw();
    if (form || err) drawForm();
    drawHelp();
  });
  const placed = () => m.groups.flatMap(g => g.items).filter(i => i.at).length;

  const create = (t, at) => run(async () => {
    const g = m.groups.find(x => x.id === t.g), used = new Set((g?.items || []).map(i => i.name));
    let name = t.name;
    if (t.g !== 'venditori') for (let n = (g?.items || []).filter(i => i.ic === t.icon || i.icon === t.icon).length + 1; used.has(name) || name === t.name; n++) name = `${t.name} ${n}`;
    sel = (await post({ icon: t.icon, name, at })).key;
    show(t.g);
  }).then(() => { const n = el('eName'); n?.focus(); n?.select(); });
  const put = (at) => run(async () => {
    const o = byKey(sel), next = [...o.g.items.slice(o.g.items.indexOf(o.i) + 1), ...o.g.items].find(i => !i.at && i.key !== sel);
    await post({ key: sel, at });
    sel = next?.key || sel; // dall'elenco si va avanti da soli con la voce dopo
  });
  const remove = (key) => run(async () => { await post({ key, at: null }); if (key.startsWith('x:')) sel = null; });

  function drawForm() {
    const o = sel && byKey(sel), box = el('mInfo');
    if (!o) sel = null;
    box.hidden = !o;
    if (!o) { box.innerHTML = ''; return; }
    const i = o.i;
    box.innerHTML = `<form class="ed-form" id="eForm"><div class="ed-head"><span class="ed-face">${picture(o)}</span><b>${esc(o.g.label)}</b><button type="button" class="btn-sm" data-ed="close" aria-label="Chiudi">×</button></div>
      <label>Nome<input id="eName" name="name" maxlength="80" value="${esc(i.name)}" autocomplete="off"></label>
      <label>Nota<textarea name="note" maxlength="500" rows="2" placeholder="Come ci si arriva, cosa serve…">${esc(i.note || '')}</textarea></label>
      ${o.g.id === 'zone' ? '' : `<label class="check"><input type="checkbox" name="label" ${i.label ? 'checked' : ''}> Scrivi il nome sulla mappa</label>`}
      ${i.at ? '' : '<p class="muted">Non è sulla mappa: clicca dove si trova.</p>'}
      <div class="ed-row">${o.g.id === 'zone' && !i.key.startsWith('x:') ? '' : `<button type="button" class="btn-sm" data-ed="swap" aria-pressed="${swap}">${swap ? 'Scegli l\'icona a destra' : 'Cambia icona'}</button>`}
      ${i.at ? '<button type="button" class="btn-sm" data-ed="del">Togli dalla mappa</button>' : ''}${i.mine && !i.key.startsWith('x:') ? '<button type="button" class="btn-sm" data-ed="reset">Rimetti com\'era</button>' : ''}</div></form>`;
    const f = el('eForm');
    f.onsubmit = (e) => { e.preventDefault(); document.activeElement?.blur(); };
    f.onchange = (e) => {
      const { name, type, checked, value } = e.target, key = sel;
      if (name === 'name' && !value.trim()) { e.target.value = i.name; return; }
      run(() => post({ key, [name]: type === 'checkbox' ? checked : value }), { form: false }); // il modulo resta com'è: si può continuare a scrivere
    };
    f.onclick = (e) => {
      e.stopPropagation(); // il modulo si ridisegna: la mappa sotto prenderebbe il clic per suo
      const what = e.target.closest('[data-ed]')?.dataset.ed, key = sel;
      if (what === 'close') { sel = null; swap = false; refresh(); }
      if (what === 'del') remove(key);
      if (what === 'reset') run(() => post({ key, reset: true }));
      if (what === 'swap') { swap = !swap; tool = null; refresh(); }
    };
  }
  function drawHelp() {
    const waiting = tool && m.groups.find(g => g.id === tool.g)?.items.filter(i => !i.at && i.key.startsWith('c:')).length;
    el('eHelp').innerHTML = `${err ? `<div class="error">${esc(err)}</div>` : ''}<p>${swap ? 'Scegli la nuova icona.' : tool ? `<b>${esc(tool.name)}</b>: clicca sulla mappa per metterne uno, anche più di uno. Esc per smettere.`
      : sel && !byKey(sel)?.i.at ? `Clicca sulla mappa dove si trova <b>${esc(byKey(sel).i.name)}</b>.` : 'Scegli un\'icona e clicca sulla mappa, oppure trascinala. I punti già messi si trascinano; un clic li apre.'}</p>
      ${waiting ? `<p class="muted">Nell'elenco qui sotto ce ne sono ${waiting} ancora da mettere: usa quelli, così il sito sa dire quali hai già trovato.</p>` : ''}
      <small class="muted">${placed()} punti sulla mappa, salvati</small>`;
  }
  function drawPalette() {
    const q = find.trim().toLowerCase();
    el('ePalette').innerHTML = m.palette.map(s => {
      const list = s.icons.filter(i => !q || i.name.toLowerCase().includes(q));
      return list.length ? `<h3>${esc(s.label)}</h3><div class="ed-grid">${list.map(i => `<button type="button" draggable="true" data-tool="${esc(i.icon)}" aria-pressed="${tool === i}" title="${esc(i.name)}">${i.icon === 'testo' ? '<span class="ed-text">Aa</span>' : picture({ i: i.icon.startsWith('/') ? { icon: i.icon } : { ic: i.icon }, g: { id: i.g, label: '' } })}<small>${esc(i.name)}</small></button>`).join('')}</div>` : '';
    }).join('') || '<p class="muted">Nessuna icona con questo nome.</p>';
  }
  const refresh = () => { redraw(); drawForm(); drawHelp(); drawPalette(); };

  el('mTools').innerHTML = `<div class="ed-row"><button type="button" class="btn-sm" id="eUndo">Annulla</button><button type="button" class="btn-sm" id="eSave">Scarica una copia</button></div>
    <label class="check"><input type="checkbox" id="eAuto"> Parti dai punti presi dal gioco</label>
    <div id="eHelp" aria-live="polite"></div><input type="search" id="eFind" placeholder="Cerca un'icona" aria-label="Cerca un'icona"><div id="ePalette" class="ed-palette"></div>`;
  el('eAuto').checked = !m.clean;
  el('eAuto').onchange = (e) => { const clean = !e.target.checked; run(() => post({ clean })); };
  const undo = () => run(() => post({ undo: true })).then(() => { if (el('eAuto')) el('eAuto').checked = !m.clean; });
  el('eUndo').onclick = undo;
  el('eSave').onclick = async () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(await (await fetch(path)).json(), null, 1)], { type: 'application/json' }));
    a.download = `punti-${id}.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  el('eFind').oninput = (e) => { find = e.target.value; drawPalette(); };
  el('ePalette').onclick = (e) => {
    const t = icons.find(i => i.icon === e.target.closest('[data-tool]')?.dataset.tool), key = sel;
    if (!t) return;
    if (swap) { swap = false; run(() => post({ key, icon: t.icon })).then(drawPalette); return; }
    tool = tool === t ? null : t; sel = null;
    refresh();
  };
  el('ePalette').ondragstart = (e) => { const t = e.target.closest?.('[data-tool]'); if (t) { e.dataTransfer.setData('text/x-blueghost', t.dataset.tool); e.dataTransfer.effectAllowed = 'copy'; } };
  view.ondragover = (e) => { if (e.dataTransfer.types.includes('text/x-blueghost')) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } };
  view.ondrop = (e) => {
    const t = icons.find(i => i.icon === e.dataTransfer.getData('text/x-blueghost')), at = toMap(e);
    e.preventDefault();
    if (t && at) create(t, at);
  };

  // Tastiera: Esc lascia, Ctrl+Z annulla; su un punto le frecce lo spostano e Canc lo toglie.
  let nudged = null;
  const keys = (e) => {
    if (!view.isConnected) { document.removeEventListener('keydown', keys); return; }
    if (e.key === 'Escape') { tool = null; swap = false; sel = null; refresh(); return; }
    if (e.target.matches?.('input:not([type=checkbox]), textarea, select')) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); return; }
    const mk = e.target.closest?.('.mk'), o = mk && byKey(mk.dataset.k), d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (o && e.key === 'Delete') remove(o.i.key);
    else if (o?.i.at && d) {
      const s = (e.shiftKey ? 10 : 1) / Math.min(scale(), 1);
      e.preventDefault();
      o.i.at = [Math.max(0, Math.min(m.w, o.i.at[0] + d[0] * s)), Math.max(0, Math.min(m.h, o.i.at[1] + d[1] * s))];
      mk.style.left = `${o.i.at[0]}px`; mk.style.top = `${o.i.at[1]}px`;
      clearTimeout(nudged); nudged = setTimeout(() => run(() => post({ key: o.i.key, at: o.i.at })), 400);
    }
  };
  document.addEventListener('keydown', keys);
  refresh();

  return {
    get current() { return sel; },
    click(key, at) {
      if (tool && at) create(tool, at);
      else if (key) { sel = key; swap = false; refresh(); }
      else if (sel && !byKey(sel)?.i.at && at) put(at);
      else { sel = null; swap = false; refresh(); }
    },
    pick(key) { tool = null; swap = false; sel = key; const o = byKey(key); show(o.g.id); refresh(); if (o.i.at) goTo(o.i.at); },
    move(key, at) { sel = key; run(() => post({ key, at })); },
    remove,
    close() { document.removeEventListener('keydown', keys); view.ondragover = view.ondrop = null; el('mTools').innerHTML = ''; },
  };
}
