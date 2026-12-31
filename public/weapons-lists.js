// Elenchi con i filtri: #/s/armi?tab=armi (o tab=schemi) e #/s/armature?tab=armature. Titolo e pezzo in grande, filtri in una riga che resta in alto.
// Ogni filtro è un link alla stessa pagina con quel valore cambiato: scelto di nuovo, si toglie.
import { SEZIONI, SCAFFALI_CLASSE } from './weapons-ideas.js';
import { markOwned, modeNav } from './collections-mode.js';

const KINETIC = '#dfe8f3';
const SORTS = [['tier', 'Rarità'], ['name', 'Nome'], ['type', 'Tipo'], ['index', 'Più recenti']];
const LABEL = { typeName: 'Tipo', tier: 'Rarità' };
const TESTI = {
  armi: { all: 'Tutte le armi', group: 'Elemento', one: 'arma', many: 'armi', none: 'Nessuna arma così' },
  schemi: { all: 'Tutti gli schemi', group: 'Elemento', one: 'schema', many: 'schemi', none: 'Nessuno schema così' },
  armature: { all: 'Tutte le armature', group: 'Classe', one: 'pezzo', many: 'pezzi', none: 'Nessun pezzo così' },
};
// Posto sul corpo di un tipo di armatura: Casco e Cappuccio stanno entrambi in "Testa".
const slotOf = (type) => SCAFFALI_CLASSE.findIndex(s => s.types.includes(type));

export async function viewList(secId, params, { $app, api, esc, img, fmt, defLink, pager, PAGE, ARROW, ELEMENT_COLORS, TIER_COLORS, stale, own, mode = '' }) {
  const kit = SEZIONI[secId], arm = secId === 'armature', by = kit.filter; // by: 'dmg' per le armi, 'cls' per le armature
  const f = Object.fromEntries(['q', 'typeName', 'tier', by, 'sort', 'all', 'variants'].map(k => [k, params.get(k) || '']));
  f.mostra = mode; // tutto, solo ciò che hai (ok) o solo ciò che manca (no)
  const offset = Number(params.get('offset') || 0);
  const data = await api(`section/${secId}?${new URLSearchParams({ tab: params.get('tab') || secId, ...f, limit: PAGE, offset, ...(own && { mio: 1 }) })}`);
  if (stale()) return;

  const text = TESTI[data.tab] || TESTI[secId];
  const base = `/s/${secId}`, sort = f.sort || 'tier';
  const damage = new Map(data.facets.damageTypes.map(d => [String(d.v), d]));
  const colorOf = (id) => (arm ? kit.groups.find(g => g.id === String(id))?.color : ELEMENT_COLORS[id]) || KINETIC;
  const nameOf = (e) => (e.variants > 1 && e.base_name) || e.name;
  const href = (patch) => {
    const p = new URLSearchParams({ tab: data.tab });
    for (const [k, v] of Object.entries({ ...f, ...patch })) if (v !== '') p.set(k, v);
    return esc(`#${base}?${p}`);
  };
  const elIcon = (id, s) => { const d = damage.get(String(id)); return d?.icon ? `<img src="${img(d.icon)}" alt="${esc(d.name)}" width="${s}" height="${s}">` : ''; };
  const options = {
    [by]: kit.groups.filter(g => arm || damage.has(g.id)).map(g => ({ v: g.id, label: g.name || damage.get(g.id).name, mark: elIcon(g.id, 22), color: colorOf(g.id) })),
    tier: data.facets.tiers.map(t => ({ v: String(t.v), label: t.label, mark: '<i></i>', color: TIER_COLORS[t.v] })),
    // Armature: dalla testa ai piedi, e con una classe scelta solo i pezzi che quella classe può indossare.
    typeName: data.facets.typeNames.filter(t => !arm || !f.cls || SCAFFALI_CLASSE.some(s => s.types[f.cls] === t.v)).map(t => ({ v: t.v, label: t.v }))
      .sort((a, b) => (arm ? slotOf(a.v) - slotOf(b.v) : 0) || a.label.localeCompare(b.label, 'it')),
  };
  const picked = (k) => options[k].find(o => o.v === f[k]);
  const el = f[by] ? colorOf(f[by]) : '#6fc3ff';
  const any = f.q || f[by] || f.tier || f.typeName;
  const reset = any ? `<a class="wl-reset" href="${href({ q: '', [by]: '', tier: '', typeName: '' })}">Azzera filtri</a>` : '';

  const item = (k, o) => { const on = o.v === f[k]; return `<a href="${href({ [k]: on ? '' : o.v })}" data-k="${esc(`${k}:${o.v}`)}" ${on ? 'aria-current="true"' : ''} style="--c:${o.color || 'var(--el)'}">${o.mark || ''}<span>${esc(o.label)}</span></a>`; };
  const menu = (k, face, body) => `<details class="wl-menu wl-m-${k}" data-m="${k}"><summary data-k="m:${k}">${face}<i class="nav-chev"></i></summary><div class="wl-pop">${body}</div></details>`;
  const list = (k) => `<div class="wl-opts">${options[k].map(o => item(k, o)).join('')}</div>`;
  const pick = (k) => { const p = picked(k); return options[k].length < 2 ? '' : menu(k, p ? `${p.mark && k === 'tier' ? `<em style="--c:${p.color}">${p.mark}</em>` : ''}<b>${esc(p.label)}</b>` : LABEL[k], list(k)); };
  const sorting = menu('sort', `<span class="wl-dim">Ordina</span> ${SORTS.find(s => s[0] === sort)?.[1] ?? ''}`,
    `<div class="wl-opts">${SORTS.map(([v, l]) => `<a href="${href({ sort: v === 'tier' ? '' : v })}" ${v === sort ? 'aria-current="true"' : ''}><span>${l}</span></a>`).join('')}</div>
     <div class="wl-opts wl-more">${[['variants', 'Ogni versione'], ['all', 'Voci nascoste']].map(([k, l]) => `<a href="${href({ [k]: f[k] ? '' : '1' })}" ${f[k] ? 'aria-current="true"' : ''}><span>${l}</span></a>`).join('')}</div>`);
  const search = `<form class="wl-find"><input type="search" name="q" data-k="q" value="${esc(f.q)}" placeholder="Cerca per nome" aria-label="Cerca per nome"></form>`;
  const tabs = arm ? '' : `<nav class="wl-tabs" aria-label="Elenco">${[['armi', 'Armi'], ['schemi', 'Schemi']].map(([v, l]) => `<a href="#${base}?tab=${v}${mode ? `&mostra=${mode}` : ''}" ${v === data.tab ? 'aria-current="true"' : ''}>${l}</a>`).join('')}</nav>`;
  const back = `<a class="wx-back" href="#${base}${mode ? `?mostra=${mode}` : ''}">${ARROW} ${kit.nav}</a>`;
  const count = `<b>${fmt(data.total)}</b> ${data.total === 1 ? text.one : text.many}`;
  // Gli schemi Bungie non li segna nella collezione: lì il selettore non serve.
  const seg = data.own && (data.own.ok || data.own.no || mode) ? modeNav(mode, data.own, fmt, (m) => href({ mostra: m }), !arm && data.tab !== 'schemi') : '';
  const empty = mode && data.own?.all ? `<div class="wl-empty"><h2>${mode === 'ok' ? 'Qui non hai ancora niente' : 'Qui non ti manca niente'}</h2><p><a href="${href({ mostra: '' })}">Vedi tutto</a></p></div>`
    : `<div class="wl-empty"><h2>${text.none}</h2><p>Prova a togliere un filtro.</p>${reset}</div>`;
  const pages = pager(data.total, offset, base, params);

  // Risultati divisi per rarità o per tipo, quando l'ordine lo permette.
  const key = { tier: 'tier_name', type: 'type_name' }[sort];
  const groups = [];
  for (const e of data.rows) {
    const name = key ? e[key] || 'Altro' : '';
    if (groups.at(-1)?.name !== name) groups.push({ name, color: sort === 'tier' ? TIER_COLORS[e.tier_type] : 'var(--el)', rows: [] });
    groups.at(-1).rows.push(e);
  }
  const heading = (g) => g.name && !(sort === 'tier' && f.tier) && !(sort === 'type' && f.typeName) ? `<h2 class="wl-group" style="--c:${g.color}">${esc(g.name)}</h2>` : '';
  // La classe si legge solo quando serve: non con una classe già scelta, né per "Mantello dei cacciatori" e simili.
  const sub = (e) => arm ? `<span>${esc(e.type_name)}${!f.cls && slotOf(e.type_name) !== 4 && kit.groups[e.class_type] ? `, ${kit.groups[e.class_type].name}` : ''}</span>` : `${elIcon(e.damage_type_hash, 16)}<span>${esc(e.type_name)}</span>`;
  const wall = () => !data.rows.length ? empty : groups.map(g => `${heading(g)}<div class="wl-wall">${g.rows.map(e => `<a class="wl-gun" href="${defLink(e.tbl, e.id)}" style="--el:${colorOf(e[kit.field])}">
      <img class="art" loading="lazy" src="${img(e.image)}" alt=""><span class="wl-tag"><b>${esc(nameOf(e))}</b><span>${sub(e)}${e.variants > 1 ? `<small title="${e.variants} versioni con lo stesso nome">×${e.variants}</small>` : ''}</span></span></a>`).join('')}</div>`).join('') + pages;

  const keep = $app.querySelector('.wl') && { k: document.activeElement?.dataset?.k };
  $app.innerHTML = page();
  const root = $app.querySelector('.wl');
  if (own) markOwned(root.querySelector('.wl-out'), own, !!mode);
  if (keep?.k) root.querySelector(`.wl-bar [data-k="${CSS.escape(keep.k)}"]:not(.wl-pop *)`)?.focus({ preventScroll: true });
  const form = root.querySelector('.wl-find');
  form.onsubmit = (e) => { e.preventDefault(); location.hash = new DOMParser().parseFromString(href({ q: form.q.value.trim() }), 'text/html').body.textContent; };
  form.q.onsearch = () => { if (!form.q.value && f.q) form.requestSubmit(); };
  // Un solo menu aperto; si chiude con Esc o con un clic fuori.
  const menus = [...root.querySelectorAll('.wl-menu')];
  menus.forEach(m => { m.ontoggle = () => { if (m.open) menus.forEach(o => { if (o !== m) o.open = false; }); }; });
  root.addEventListener('click', (e) => { menus.forEach(m => { if (!m.contains(e.target)) m.open = false; }); });
  root.addEventListener('keydown', (e) => { const m = e.key === 'Escape' && menus.find(o => o.open); if (m) { m.open = false; m.querySelector('summary').focus(); } });

  // Passando a un'altra classe il tipo scelto diventa quello corrispondente: Casco → Cappuccio.
  function groupHref(o) {
    const on = o.v === f[by], slot = arm && !on && f.typeName ? slotOf(f.typeName) : -1;
    return href({ [by]: on ? '' : o.v, ...(slot >= 0 ? { typeName: SCAFFALI_CLASSE[slot].types[o.v] } : {}) });
  }

  function page() {
    const lead = data.rows[0], e = kit.groups.find(x => x.id === f[by]);
    const title = f.typeName || picked(by)?.label || picked('tier')?.label || text.all;
    const rest = [f.typeName && picked(by)?.label, title !== picked('tier')?.label && picked('tier')?.label, f.q && `“${f.q}”`].filter(Boolean).join(', ');
    return `<div class="wx wl ${arm ? 'wl-arm' : ''}" style="--el:${el}">
      <header class="wl-hero">${lead ? `<img class="wl-hero-art" src="${img(lead.image)}" alt="">` : ''}
        <div class="wl-line">${back}${tabs}${seg}</div>
        <h1>${f[by] && !f.typeName ? elIcon(f[by], 54) : ''}${esc(title)}</h1>
        <p class="wl-count">${count}${rest ? `<span>${esc(rest)}</span>` : e ? `<span>${esc(e.say)}</span>` : ''}</p></header>
      <div class="wl-bar">
        <nav class="wl-els" aria-label="${text.group}">${options[by].length > 1 ? options[by].map(o => `<a href="${groupHref(o)}" data-k="${by}:${o.v}" title="${esc(o.label)}" ${o.v === f[by] ? 'aria-current="true"' : ''} style="--c:${o.color}">${o.mark || esc(o.label)}</a>`).join('') : ''}</nav>
        ${pick('typeName')}${pick('tier')}${search}${reset}<span class="wl-gap"></span>${sorting}</div>
      <div class="wl-out">${wall()}</div></div>`;
  }
}
