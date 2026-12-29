// Venditori (#/venditori, anche #/negozi) come un negozio online: si sceglie una categoria e ogni oggetto dice chi ha l'offerta migliore.
// Le vetrine arrivano da /api/negozi?tutti=1. Filtri nell'indirizzo: c categoria, t tipo, k classe, v venditore, o ordine, q testo.
import { gradeBadge, GRADES } from './roll-grade.js';
import { allShops, owner } from './shops.js';

const XUR = '2190858386', LOOKS = [14, 17, 18, 19, 21, 22, 24];
const CATS = [['', 'Tutto'], ['armi', 'Armi'], ['armature', 'Armature'], ['estetica', 'Estetica'], ['taglie', 'Taglie'], ['materiali', 'Materiali e altro']];
const catOf = (it) => it.itemType === 3 ? 'armi' : it.itemType === 2 ? 'armature' : LOOKS.includes(it.itemType) ? 'estetica' : it.itemType === 26 ? 'taglie' : 'materiali';
const gradeAt = (it) => { const i = GRADES.indexOf(it.grade?.g); return i < 0 ? GRADES.length : i; };
// Due prezzi si confrontano solo se usano la stessa, unica valuta.
const price = (it) => it.costs?.length === 1 ? it.costs[0] : null;
const cheaper = (a, b) => { const x = price(a), y = price(b); return x && y && x.name === y.name ? x.quantity - y.quantity : 0; };
// Conta prima la qualità (voto del roll o totale delle statistiche), poi il prezzo.
export const better = (a, b) => gradeAt(a) - gradeAt(b) || (b.total || 0) - (a.total || 0) || cheaper(a, b);

// Una scheda per oggetto, con le offerte dalla migliore. why: perché la prima vince; vuoto se non c'è un vero confronto.
export function catalog(shops) {
  const by = new Map();
  for (const s of shops) for (const it of s.items) {
    const key = `${catOf(it)}|${it.name}|${it.classType ?? 3}`;
    if (!by.has(key)) by.set(key, []);
    by.get(key).push({ ...it, shop: s });
  }
  return [...by.values()].map(offers => {
    offers.sort((a, b) => better(a, b) || a.shop.name.localeCompare(b.shop.name, 'it'));
    const [a, b] = offers;
    const why = !b ? '' : gradeAt(a) !== gradeAt(b) ? 'Roll migliore' : (a.total || 0) !== (b.total || 0) ? 'Statistiche più alte' : cheaper(a, b) ? 'Prezzo più basso' : '';
    return { name: a.name, cat: catOf(a), type: a.type || '', classType: a.classType ?? 3, best: a, offers, why };
  });
}

export async function viewMarket(params, d) {
  const { $app, api, esc, img } = d;
  const [data, t] = await Promise.all([api('negozi?tutti=1'), api('today').catch(() => ({}))]);
  if (d.stale()) return;
  const known = allShops(d, data, t.xur), people = data.places.flatMap(p => p.vendors);
  const shops = people.map(v => {
    const s = known.find(x => x.id === (v.id === XUR ? 'xur' : v.id));
    return { id: s?.id || v.id, vendor: v.id, name: v.name, image: v.image, place: v.place, change: s?.change, away: s?.away, items: [...(s?.items || []), ...(data.stock?.[v.id] || [])] };
  });
  const goods = catalog(shops), at = Object.fromEntries(['c', 't', 'k', 'v', 'o', 'q'].map(k => [k, params.get(k) || '']));
  if (!params.size && goods.some(g => g.cat === 'armi')) at.c = 'armi';

  const link = (it) => it.itemType === 3 && it.plugs?.length ? d.rollLink(it) : d.defLink(d.ITEM_TBL, it.hash);
  const cost = (it) => it.costs?.length ? it.costs.map(c => `<span class="mkt-cost">${c.icon ? `<img src="${img(c.icon)}" alt="">` : ''}${c.quantity.toLocaleString('it-IT')} ${esc(c.name)}</span>`).join('') : '<span class="mkt-cost">Prezzo non indicato</span>';
  const quality = (it) => it.grade ? gradeBadge(it.grade, esc) : it.total ? `<span class="mkt-total">Totale statistiche ${it.total}</span>` : '';
  const seller = (it) => `<span class="mkt-by">${it.shop.image ? `<img src="${img(it.shop.image)}" alt="">` : ''}${esc(it.shop.name)}</span>`;
  const kind = (g) => g.cat === 'armature' && g.classType < 3 ? `${g.type}, ${d.CLASSES[g.classType]}` : g.type;

  const card = (g) => `<article class="mkt-card${g.best.tierType === 6 ? ' exotic' : ''}"><a class="mkt-top" href="${link(g.best)}"><img src="${img(g.best.icon)}" alt="" loading="lazy"><span><b>${esc(g.name)}</b><small>${esc(kind(g))}</small>${quality(g.best)}</span></a>
      ${g.best.perks?.length ? `<p>${esc(g.best.perks.join(', '))}</p>` : ''}
      <div class="mkt-buy">${g.why ? `<em>${g.why}</em>` : ''}${seller(g.best)}${cost(g.best)}</div>
      ${g.offers.length > 1 ? `<div class="mkt-more"><small>Anche da</small>${g.offers.slice(1).map(o => `<a href="${link(o)}">${seller(o)}${quality(o)}${cost(o)}</a>`).join('')}</div>` : ''}</article>`;
  const hero = (g) => `<a class="mkt-hero" href="${link(g.best)}"${g.best.shot ? ` style="--shot:url('${img(g.best.shot)}')"` : ''}><small>${g.cat === 'armi' ? 'Il roll migliore tra queste armi' : 'Le statistiche più alte tra queste armature'}</small><h2>${esc(g.name)}</h2>
      <p>${esc(kind(g))} ${quality(g.best)}</p>${g.best.perks?.length ? `<p>${esc(g.best.perks.join(', '))}</p>` : ''}<div>${seller(g.best)}${cost(g.best)}</div></a>`;

  const has = (g, id) => g.offers.some(o => o.shop.id === id);
  // Un venditore scelto mostra la sua offerta, non quella degli altri.
  const only = (g) => at.v ? { ...g, best: g.offers.find(o => o.shop.id === at.v), offers: [g.offers.find(o => o.shop.id === at.v), ...g.offers.filter(o => o.shop.id !== at.v)], why: g.offers[0].shop.id === at.v ? g.why : '' } : g;
  const pass = (g, skip) => (skip === 'c' || !at.c || g.cat === at.c) && (skip === 't' || !at.t || g.type === at.t) && (skip === 'k' || !at.k || String(g.classType) === at.k)
    && (skip === 'v' || !at.v || has(g, at.v)) && (!at.q || `${g.name} ${g.type} ${g.offers.flatMap(o => o.perks || []).join(' ')}`.toLowerCase().includes(at.q.toLowerCase()));
  const chips = (key, title, list) => list.length > 1 || at[key] ? `<div class="mkt-filter"><h3>${title}</h3><div>${[['', 'Tutti'], ...list].map(([id, label, n]) => `<button type="button" data-set="${key}" data-to="${esc(id)}" aria-pressed="${at[key] === id}">${esc(label)}${n ? `<small>${n}</small>` : ''}</button>`).join('')}</div></div>` : '';
  const count = (key, of) => { const m = new Map(); for (const g of goods.filter(x => pass(x, key))) for (const x of of(g)) m.set(x, (m.get(x) || 0) + 1); return [...m]; };

  const result = () => {
    const list = goods.filter(g => pass(g)).map(only), one = shops.find(s => s.id === at.v);
    list.sort((a, b) => (at.o === 'prezzo' ? (price(a.best)?.name || '~').localeCompare(price(b.best)?.name || '~', 'it') || cheaper(a.best, b.best) : at.o === 'nome' ? 0 : better(a.best, b.best)) || a.name.localeCompare(b.name, 'it'));
    const top = ['armi', 'armature'].includes(at.c) && !at.o ? list[0] : null, star = top && (top.best.grade || top.best.total) ? top : null;
    return `<nav class="mkt-cats" aria-label="Categorie">${CATS.map(([id, label]) => { const all = goods.filter(g => !id || g.cat === id); return all.length ? `<button type="button" data-set="c" data-to="${id}" aria-pressed="${at.c === id}"><b>${label}</b><small>${all.length}</small></button>` : ''; }).join('')}</nav>
      <div class="mkt-shop"><aside>${chips('t', 'Tipo', at.c ? count('t', g => g.type ? [g.type] : []).map(([x, n]) => [x, x, n]).sort((a, b) => a[1].localeCompare(b[1], 'it')) : [])}
        ${at.c === 'armature' ? chips('k', 'Classe', count('k', g => g.classType < 3 ? [String(g.classType)] : []).sort().map(([x, n]) => [x, d.CLASSES[x], n])) : ''}
        ${chips('v', 'Venditore', count('v', g => [...new Set(g.offers.map(o => o.shop.id))]).map(([x, n]) => [x, shops.find(s => s.id === x).name, n]))}</aside>
      <div><div class="mkt-bar"><span>${list.length} ${list.length === 1 ? 'oggetto' : 'oggetti'}${one ? ` da ${esc(one.name)}${one.change ? `, cambia tra ${d.until(one.change)}` : ''}` : ''}</span>
          <label>Ordina per <select data-order>${[['', 'Migliori'], ['prezzo', 'Prezzo'], ['nome', 'Nome']].map(([v, l]) => `<option value="${v}"${at.o === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label></div>
        ${star ? hero(star) : ''}<div class="mkt-grid">${list.filter(g => g !== star).map(card).join('')}</div>
        ${list.length ? '' : `<p class="muted">${one?.away ? `${esc(one.name)} torna tra ${d.until(one.change)}.` : 'Nessun oggetto con questi filtri.'}</p>`}</div></div>`;
  };
  const person = (s) => { const inside = `${s.image ? `<img src="${img(s.image)}" alt="" loading="lazy">` : '<i></i>'}<span><b>${esc(s.name)}</b><small>${esc(people.find(v => v.id === s.vendor).role)}${s.place && s.place !== 'La Torre' ? `, ${esc(s.place)}` : ''}</small>${s.away ? `<em>Torna tra ${d.until(s.change)}</em>` : s.items.length ? `<em>${s.items.length} oggetti in vendita</em>` : ''}</span>`;
    return s.items.length ? `<button class="sh-person" type="button" data-shop="${s.id}">${inside}</button>` : `<div class="sh-person">${inside}</div>`; };

  $app.innerHTML = `<div class="mkt"><header class="mkt-head"><div><h1 class="page-title">Venditori</h1><p class="muted">Tutto quello che si vende in gioco adesso, con il venditore che ha l’offerta migliore.${data.demo ? ' Profilo di prova: le vetrine sono finte.' : ''}</p></div>
      ${goods.length ? `<input type="search" data-q value="${esc(at.q)}" placeholder="Cerca un oggetto o un perk" aria-label="Cerca tra gli oggetti in vendita">` : ''}</header>
    ${params.get('errore') ? `<div class="error">${esc(params.get('errore'))}</div>` : ''}
    ${goods.length ? '<div data-shopfront></div>' : '<p class="mkt-none">In questo momento il sito non riesce a leggere le vetrine dal gioco. Qui sotto trovi chi vende e dove.</p>'}
    ${data.places.map(p => `<section class="nw-block"><h2>${p.label === 'Torre' ? 'Venditori della Torre' : 'Venditori nelle destinazioni'}</h2><div class="sh-people">${p.vendors.map(v => person(shops.find(s => s.vendor === v.id))).join('')}</div></section>`).join('')}
    ${owner(data.owner, '', esc)}</div>`;

  const front = $app.querySelector('[data-shopfront]');
  const draw = (keep) => {
    if (!front) return;
    front.innerHTML = result();
    const q = new URLSearchParams(Object.entries(at).filter(([, v]) => v));
    if (keep) history.replaceState(null, '', `#/venditori${q.size ? `?${q}` : '?c='}`);
  };
  draw();
  if (front) {
    front.onclick = (e) => {
      const b = e.target.closest('[data-set]');
      if (!b) return;
      const { set, to } = b.dataset;
      at[set] = to;
      if (set === 'c') at.t = at.k = '';
      // Se il filtro nuovo non lascia niente, cadono gli altri.
      if (!goods.some(g => pass(g))) for (const k of ['t', 'k', 'v']) if (k !== set) at[k] = '';
      draw(true);
      front.querySelector(`[data-set="${set}"][data-to="${CSS.escape(to)}"]`)?.focus({ preventScroll: true });
    };
    front.onchange = (e) => { if (e.target.matches('[data-order]')) { at.o = e.target.value; draw(true); front.querySelector('[data-order]').focus(); } };
    $app.querySelector('[data-q]').oninput = (e) => { at.q = e.target.value.trim(); draw(true); };
    $app.querySelectorAll('[data-shop]').forEach(b => { b.onclick = () => { Object.assign(at, { c: '', t: '', k: '', q: '', v: b.dataset.shop }); $app.querySelector('[data-q]').value = ''; draw(true); front.scrollIntoView({ block: 'start' }); }; });
  }
  const off = $app.querySelector('[data-unlink]');
  if (off) off.onclick = async () => {
    if (!confirm('Scollegare l’account dei negozi? Le vetrine spariranno per tutti.')) return;
    await fetch('/api/negozi/scollega', { method: 'POST' });
    viewMarket(new URLSearchParams(), d);
  };
}
