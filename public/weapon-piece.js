// Pagina di un'arma (da viewDetail in app.js): stessa apertura e stesse sezioni dei pezzi d'armatura.
import { SEZIONI } from './weapons-ideas.js';
import { heroHtml, rowsHtml, loreHtml, whereHtml, wirePiece, loadLinked } from './armor-piece.js';

import { gradeRoll, gradeWhy, gradeBadge, MODES } from './roll-grade.js';

const PERKS = '4241085061', INTRINSIC = '3956125808', COSMETIC = '2048875504';
const LOOK_TYPE = /^Decoro/;

export function viewWeaponPiece(id, { def, refs, item }, params, ctx) {
  const { $app, api, esc, img, fmt, signed, defLink, ITEM_TBL, TIER_COLORS, ELEMENT_COLORS, AMMO, sockKey, pickable, clarityText, CLARITY_CREDIT, compendiumText, COMPENDIUM_CREDIT, kwChip, wireCalc, loadUsedBy, compendiumPanel, clarityPanel, jsonTree, DEV } = ctx;
  const name = def.displayProperties?.name || `#${id}`, type = def.itemTypeDisplayName || 'Arma', tier = def.inventory || {};
  const dmg = item.damageType, group = SEZIONI.armi.groups.find(g => g.id === String(dmg?.id));
  const ammo = AMMO[def.equippingBlock?.ammoType];
  const socks = (h) => (item.sockets || []).filter(c => String(c.categoryHash) === h).flatMap(c => c.sockets).filter(s => s.plugs?.length);
  const statText = (stats) => Object.entries(stats || {}).map(([h, v]) => `${item.statNames[h] || h} ${signed(v)}`).join(', ');

  // ---------- testata ----------
  const frames = socks(INTRINSIC), frame = frames[0]?.plugs.find(p => String(p.hash) === String(frames[0].initial)) || frames[0]?.plugs[0];
  const perkBody = (p) => `<img src="${img(p.icon)}" alt=""><span><b>${esc(p.name)}</b><span>${esc(p.description || '')}</span></span>`;
  const lookSock = socks(COSMETIC).find(s => pickable(item, s) && s.plugs.some(p => LOOK_TYPE.test(p.type || '')));
  const lookImg = (p) => img(`/common/destiny2_content/screenshots/${p.hash}.jpg`);
  const looks = !def.screenshot || !lookSock ? [] : lookSock.plugs.filter(p => LOOK_TYPE.test(p.type || '')).slice(0, 5);
  const lookBtn = (src, title, small, attrs) => `<button type="button" ${attrs}><img src="${src}" alt=""><b>${esc(title)}</b><small>${small}</small></button>`;
  const rack = !looks.length ? '' : `<nav class="wv-rack" aria-label="Aspetti">${lookBtn(img(def.screenshot), name, 'Aspetto originale', 'data-original aria-pressed="true"')}${
    looks.map(p => lookBtn(lookImg(p), p.name, 'Decoro', `data-s="${sockKey(lookSock)}" data-h="${p.hash}" aria-pressed="false"`)).join('')}</nav>`;

  // ---------- statistiche ----------
  const attr = (s) => `title="${esc(s.description)}" data-stat="${s.hash}"`;
  const nums = item.stats.filter(s => !s.bar), bars = item.stats.filter(s => s.bar);
  const stats = `<div class="wq-stats" id="calcStats"><label class="b-switch calc-enh" hidden><input type="checkbox" id="calcEnh"><i></i>Perk migliorati</label>
    ${nums.length ? `<div class="wq-nums">${nums.map(s => `<div ${attr(s)}><span class="stat-v">${fmt(s.value)}</span><span>${esc(s.name)}</span></div>`).join('')}</div>` : ''}
    <div class="wq-bars">${bars.map(s => `<div class="stat" ${attr(s)}><span class="stat-n">${esc(s.name)}</span>
      <span class="bar"><i style="width:${Math.min(100, (s.value / (s.max || 100)) * 100)}%"></i></span><span class="stat-v">${fmt(s.value)}</span></div>`).join('')}</div></div>`;

  // ---------- perk e modifiche ----------
  const plug = (p, s) => {
    const body = `<img loading="lazy" src="${img(p.icon)}" alt=""><span><b>${esc(p.name)}</b>${p.canRoll ? '' : '<small>Non più ottenibile</small>'}</span>${p.enhanced ? '<i class="wq-enh" title="Ha una versione migliorata"></i>' : ''}<span class="wq-d">${esc(p.description || '')}</span>`;
    const cls = `wq-plug${p.canRoll ? '' : ' retired'}`;
    return pickable(item, s) ? `<button type="button" class="${cls}" data-s="${sockKey(s)}" data-h="${p.hash}" aria-pressed="false">${body}</button>`
      : `<a class="${cls}" href="${defLink(ITEM_TBL, p.hash)}">${body}</a>`;
  };
  const isCatalyst = (s) => s.plugs.some(p => /^Catalizzatore/.test(p.name));
  const kindOf = (s) => { const t = new Set(s.plugs.map(p => p.type)); return isCatalyst(s) ? 'Catalizzatore' : (t.size === 1 && [...t][0]) || s.label || 'Altro'; };
  const more = (s) => s.total > s.plugs.length ? `<p class="wq-more">e altri ${fmt(s.total - s.plugs.length)}</p>` : '';
  // Il telaio sta già nella testata: qui torna solo se si può scegliere.
  const cols = [...frames.filter(s => s.plugs.length > 1), ...socks(PERKS)];
  const perks = cols.length ? `<div class="wq-cols">${cols.map(s => `<div class="wq-col"><h4>${esc(kindOf(s))}</h4>${s.plugs.map(p => plug(p, s)).join('')}${more(s)}</div>`).join('')}</div>` : '';

  const modSocks = (item.sockets || []).filter(c => ![PERKS, INTRINSIC, COSMETIC].includes(String(c.categoryHash))).flatMap(c => c.sockets).filter(s => s.plugs?.length && pickable(item, s));
  const modName = (s) => isCatalyst(s) ? 'Catalizzatore' : s.plugs.some(p => p.tiered) ? 'Prodigio' : s.plugs.some(p => /^Modific/.test(p.type || '')) ? 'Mod' : kindOf(s);
  const mods = !modSocks.length ? '' : `<div class="wq-mods"><h3>Modifiche</h3><div class="ap-modbar"><div class="ap-seg" role="tablist" aria-label="Tipo di modifica">${modSocks.map((s, i) => `<button type="button" role="tab" data-seg="${i}" aria-selected="${!i}">${esc(modName(s))}</button>`).join('')}</div></div>
    ${modSocks.map((s, i) => `<div class="ap-modlist" data-pane="${i}" ${i ? 'hidden' : ''}>${s.plugs.map(p => { const say = (p.tiered && statText(p.stats)) || p.description || '';
      return `<button type="button" class="ap-mod" data-s="${sockKey(s)}" data-h="${p.hash}" aria-pressed="false" title="${esc(p.description || '')}"><img loading="lazy" src="${img(p.icon)}" alt=""><span><b>${esc(p.name)}</b><small>${esc(say)}</small></span></button>`; }).join('')}</div>`).join('')}</div>`;

  // ---------- come funziona ----------
  const shown = new Set((item.sockets || []).flatMap(c => c.sockets).flatMap(s => s.plugs || []).map(p => p.name));
  const extraPerks = (item.perks || []).filter(p => p.name && !shown.has(p.name)).map(p => `<div class="wv-perk ap-perk">${perkBody(p)}</div>`).join('');
  const synergy = item.keywords?.length ? `<div class="ap-syn"><b>Sinergie</b><div class="tags">${item.keywords.map(kwChip).join('')}</div></div>` : '';
  const hasNotes = (item.sockets || []).some(c => c.sockets.some(s => pickable(item, s) && s.plugs.some(p => p.clarity || p.compendium)));
  const notes = hasNotes ? '<details class="ap-notes"><summary>Numeri della community sui perk scelti, in inglese<i class="nav-chev"></i></summary><div id="wqNotes"></div></details>' : '';
  const how = extraPerks + synergy + notes + clarityPanel(item.clarity) + compendiumPanel(item.compendium);

  $app.innerHTML = `<div class="wx ap wq" style="--el:${ELEMENT_COLORS[dmg?.id ?? def.defaultDamageTypeHash] || '#dfe8f3'};--tier:${TIER_COLORS[tier.tierType] || 'var(--line2)'}">
    ${heroHtml(ctx, { def, name, rack,
      back: { href: `#/s/armi${group ? `/${group.slug}` : ''}`, label: group ? dmg.name : 'Armi' },
      all: { href: `#/s/armi?${new URLSearchParams({ tab: 'armi', typeName: type })}`, label: 'Tutte le armi di questo tipo' },
      kind: `<span>${esc([type, tier.tierTypeName?.toLowerCase(), ammo && `munizioni ${ammo.toLowerCase()}`, item.breakerType?.name].filter(Boolean).join(', '))}</span>${dmg?.name ? `<span class="wq-el">${dmg.icon ? `<img src="${img(dmg.icon)}" alt="">` : ''}${esc(dmg.name)}</span>` : ''}`,
      perk: frame ? `<div class="wv-perk ap-perk" id="wqFrame">${perkBody(frame)}</div>` : '' })}
    <section class="ap-row"><div class="ap-say"><div class="wq-stick"><h2>${cols.length ? 'Perk' : 'Statistiche'}</h2>${cols.length ? `<p>${cols.some(s => s.plugs.length > 1) ? 'Scegli i perk: i numeri cambiano qui sotto.' : 'Su quest’arma sono sempre questi.'}</p>` : ''}${stats}</div></div><div class="ap-body">${perks}${mods}</div></section>
    ${rowsHtml([
      cols.length && { title: 'Roll consigliati', say: 'Quali perk cercare, secondo la community.', body: '<div id="wqRolls"></div>' },
      how && { title: 'Come funziona', say: 'Con cosa si combina, e i numeri precisi.', body: how },
      item.lore && { title: 'La storia', say: item.lore.subtitle ? esc(item.lore.subtitle) : 'Dal libro di quest’arma.', body: loreHtml(ctx, item) },
      { title: 'Dove si trova', say: 'Come ottenerla.', body: whereHtml(ctx, item) },
      DEV && { title: 'Tutti i dati', say: `Hash <span class="mono">${esc(id)}</span>`, body: `<div class="json">${jsonTree(def, refs)}</div>` },
    ])}</div>`;
  const root = $app.querySelector('.wq');

  wirePiece(root);
  root.querySelectorAll('.wv-rack [data-h] img').forEach(i => { i.onerror = () => i.closest('button').remove(); });
  const original = root.querySelector('[data-original]');
  if (original) original.onclick = () => root.querySelector('.wv-rack [data-h].sel')?.click();

  let artNow = def.screenshot && img(def.screenshot), wanted = artNow;
  const setArt = (src) => {
    if (!src || src === wanted) return;
    wanted = src;
    const im = new Image();
    im.className = 'ap-art'; im.alt = ''; im.src = src;
    im.onload = () => { if (wanted === src) { root.querySelector('.ap-art').replaceWith(im); artNow = src; } };
    im.onerror = () => { if (wanted === src) wanted = artNow; };
  };
  // Roll consigliati: arrivano dopo la pagina. Il voto segue i perk scelti qui sopra.
  const rollsBox = root.querySelector('#wqRolls');
  // Dal profilo (?v=) arrivano anche i perk che la copia può attivare: il suo voto conta pure quelli.
  const spare = (params.get('v') || '').split('.').filter(Boolean);
  let combos = null, lastPicked = [], mine = null;
  const drawGrade = () => {
    const el = root.querySelector('#wqGrade');
    if (!el) return;
    const names = new Set(cols.flatMap(s => s.plugs.map(p => p.hash))), g = gradeRoll(combos, lastPicked.filter(p => names.has(p.hash)).map(p => [p.name]));
    const own = mine && gradeRoll(combos, mine);
    el.innerHTML = (own ? `<span class="wq-g">${gradeBadge(own, esc)}<span><b>La tua copia</b> ${esc(gradeWhy(own))}</span></span>` : '') + (g ? `<span class="wq-g">${gradeBadge(g, esc)}<span><b>I perk scelti qui sopra</b> ${esc(gradeWhy(g))}</span></span>` : '');
  };
  if (rollsBox) api(`rolls/${id}`).catch(() => ({ combos: [] })).then(r => {
    if (!root.isConnected) return;
    if (!r.combos.length) { rollsBox.closest('section')?.remove(); return; }
    combos = r.combos;
    const row = (c, m) => `<li><span class="wq-rt">${c.t.map((n, i) => `<span>${c.icons[i] ? `<img src="${img(c.icons[i])}" alt="" loading="lazy">` : ''}${esc(n)}</span>`).join('<i>+</i>')}${c[m] === 2 ? '<em>tra i migliori</em>' : ''}</span>
      ${c.x.length ? `<small>con ${c.x.map(l => esc(l.slice(0, 4).join(', '))).join(' · ')}</small>` : ''}</li>`;
    rollsBox.innerHTML = `<p id="wqGrade" class="wq-grade" aria-live="polite"></p><div class="wq-rolls">${MODES.map(([m, l]) => {
      const list = combos.filter(c => c[m]).sort((a, b) => b[m] - a[m] || b.n - a.n);
      return list.length ? `<div><h4>${l}</h4><ul>${list.slice(0, 5).map(c => row(c, m)).join('')}</ul>${list.length > 5 ? `<details><summary>${list.length === 6 ? 'Un altro consiglio' : `Altri ${list.length - 5} consigli`}</summary><ul>${list.slice(5).map(c => row(c, m)).join('')}</ul></details>` : ''}</div>` : '';
    }).join('')}</div><small class="wq-src">Consigli della community raccolti da <a href="https://github.com/48klocs/dim-wish-list-sources" target="_blank" rel="noopener">48klocs</a> (licenza MIT), aggiornati al ${new Date(r.fetchedAt).toLocaleDateString('it-IT')}. Il voto da S a F lo calcola BlueGhost.</small>`;
    drawGrade();
  });

  // A ogni scelta: aspetto nella testata, telaio scelto, testo dei perk (anche migliorati) e numeri della community.
  const onPick = (picked, enhanced) => {
    const of = (p) => (enhanced && p.enhanced) || p;
    lastPicked = picked;
    if (spare.length) mine ??= cols.map(s => s.plugs.filter(p => picked.includes(p)).concat(s.plugs.filter(p => !picked.includes(p) && (spare.includes(p.hash) || spare.includes(p.enhanced?.hash)))).map(p => p.name)).filter(c => c.length);
    drawGrade();
    const look = looks.find(p => picked.includes(p));
    setArt(look ? lookImg(look) : def.screenshot && img(def.screenshot));
    original?.setAttribute('aria-pressed', !look);
    const f = frames[0]?.plugs.length > 1 && picked.find(p => frames[0].plugs.includes(p));
    if (f) root.querySelector('#wqFrame').innerHTML = perkBody(f);
    for (const p of picked) root.querySelectorAll(`.wq-plug[data-h="${p.hash}"] .wq-d`).forEach(d => { d.textContent = of(p).description || p.description || ''; });
    const box = root.querySelector('#wqNotes');
    if (!box) return;
    const noted = picked.map(p => ({ p, c: of(p).clarity || p.clarity })).filter(({ p, c }) => c || p.compendium);
    box.innerHTML = noted.length ? `${noted.map(({ p, c }) => `<h4><a href="${defLink(ITEM_TBL, of(p).hash || p.hash)}">${esc(p.name)}</a></h4>${c ? clarityText(c) : ''}${p.compendium ? compendiumText(p.compendium) : ''}`).join('')}
      ${noted.some(n => n.c) ? CLARITY_CREDIT : ''}${noted.some(n => n.p.compendium) ? COMPENDIUM_CREDIT : ''}` : '<p>Nessun dato per i perk scelti.</p>';
  };
  wireCalc(item, `/d/${ITEM_TBL}/${id}`, params, onPick);
  loadUsedBy(ITEM_TBL, id, 60);
  loadLinked(ctx, root, id, item);
}
