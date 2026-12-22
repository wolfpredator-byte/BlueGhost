// The activity page (#/d/DestinyActivityDefinition/<hash>), from api attivita/<hash>: the loot first —
// the chosen piece large on a pedestal, the rest in a filterable strip — then each difficulty with its
// light level, modifiers and rewards, and the activity's triumphs.
import { ring } from './triumph.js';
const FALLBACK = '/img/destiny_content/pgcr/social_traveler.jpg';

// Returns false when the activity has no page, so the caller can fall back to the plain detail.
export async function viewActivity(hash, { $app, api, esc, img, fmt, stale }) {
  const A = await api(`attivita/${hash}`).catch(() => null);
  if (stale()) return true;
  if (!A) return false;
  armeria({ $app, esc, img, fmt, A, S: shared(A, { esc, img, fmt }) });
  return true;
}

// ---------- shared ----------
function shared(A, { esc, img, fmt }) {
  const art = A.art || FALLBACK;
  const party = A.party.max > 1 ? `${A.party.min === A.party.max ? A.party.max : `${A.party.min}–${A.party.max}`} Guardiani` : 'In solitaria';
  const stats = [
    A.type && ['Tipo', esc(A.type.name)],
    A.destination && ['Luogo', `<a href="#/d/DestinyDestinationDefinition/${A.destination.hash}">${esc(A.destination.name)}</a>`],
    ['Squadra', party],
    A.oath && ['Accesso', 'Giuramento del Guardiano'],
    A.guided && ['Partite guidate', 'Sì'],
  ].filter(Boolean);
  const statList = `<dl class="ac-stats">${stats.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
  const item = (i, cls = '') => `<a class="ac-item${i.tier === 6 ? ' exo' : ''}${cls}" href="#/d/DestinyInventoryItemDefinition/${i.id}" data-id="${i.id}">
      <span class="ic">${i.icon ? `<img src="${img(i.icon)}" alt="" loading="lazy">` : ''}${i.watermark ? `<img class="wm" src="${img(i.watermark)}" alt="" loading="lazy">` : ''}</span>
      <span class="t"><b>${esc(i.name)}</b><small>${esc(i.type)}</small></span></a>`;
  const mod = (m) => `<li>${m.icon ? `<img src="${img(m.icon)}" alt="" loading="lazy">` : '<i></i>'}<span><b>${esc(m.name)}</b>${m.description ? `<small>${esc(m.description)}</small>` : ''}</span></li>`;
  const triumphs = A.triumphs?.records.length ? `<div class="ac-tri">${A.triumphs.records.map(r => `<a href="#/trionfo/${r.hash}" title="${esc(r.description || '')}">
      <span class="medal">${ring({ parts: r.objectives || 1 })}${r.icon ? `<img src="${img(r.icon)}" alt="" loading="lazy">` : ''}</span><span>${esc(r.name)}</span></a>`).join('')}</div>` : '';
  const triHead = A.triumphs ? `<a class="ac-more" href="#/n/${A.triumphs.hash}">Tutti i trionfi →</a>` : '';
  const challenges = A.challenges.length ? `<ul class="ac-chal">${A.challenges.map(c => `<li><b>${esc(c.name)}</b>${c.description ? `<small>${esc(c.description)}</small>` : ''}</li>`).join('')}</ul>` : '';
  const def = A.variants.find(v => v.current) || A.variants[A.variants.length - 1] || null;
  return { art, party, statList, item, mod, triumphs, triHead, challenges, def };
}
const bg = (art, img) => `<div class="tr-bg" aria-hidden="true"><img src="${img(art)}" alt=""></div>`;
const crumbs = (A, esc) => `<nav class="tr-crumbs"><a href="#/s/attivita">Attività</a>${A.type ? `<i>/</i><span>${esc(A.type.name)}</span>` : ''}</nav>`;
// Count a number up to its new value.
function countTo(el, to) {
  const from = +el.dataset.v || 0; el.dataset.v = to;
  const t0 = performance.now(), d = 500;
  const step = (t) => { const k = Math.min(1, (t - t0) / d), e = 1 - Math.pow(1 - k, 3); el.textContent = Math.round(from + (to - from) * e); if (k < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
// The difficulty switch and the block it rewrites.
function difficulty(A, S, { esc }) {
  if (!A.variants.length) return { html: '', wire: () => {} };
  const html = `<div class="ac-diff">
      <div class="ac-diff-h">${A.variants.length > 1 ? `<nav class="ac-seg" role="tablist">${A.variants.map((v, i) => `<button type="button" role="tab" data-i="${i}"${v === S.def ? ' class="on" aria-selected="true"' : ''}>${esc(v.label)}</button>`).join('')}</nav>` : `<p class="tr-label" style="margin:0">${esc(A.variants[0].label)}</p>`}
        <p class="ac-light"><span>Livello di Luce</span><b data-v="0">0</b></p></div>
      <div class="ac-diff-b"><div><h3 class="tr-label">Modificatori</h3><ul class="ac-mods"></ul></div><div><h3 class="tr-label">Ricompense al completamento</h3><div class="ac-rew"></div></div></div>
    </div>`;
  const wire = (root) => {
    const show = (v) => {
      const b = root.querySelector('.ac-diff-b'); b.classList.add('swap');
      countTo(root.querySelector('.ac-light b'), v.light);
      setTimeout(() => {
        b.querySelector('.ac-mods').innerHTML = v.modifiers.map(S.mod).join('') || '<li class="none">Nessun modificatore.</li>';
        b.querySelector('.ac-rew').innerHTML = v.rewards.map(i => S.item(i)).join('') || '<p class="tr-note">Nessuna ricompensa fissa.</p>';
        b.classList.remove('swap');
      }, 160);
    };
    root.querySelectorAll('.ac-seg button').forEach(btn => btn.addEventListener('click', () => {
      root.querySelectorAll('.ac-seg button').forEach(x => { x.classList.toggle('on', x === btn); x.setAttribute('aria-selected', x === btn); });
      show(A.variants[btn.dataset.i]);
    }));
    show(S.def || A.variants[0]);
  };
  return { html, wire };
}

// ---------- the page ----------
function armeria({ $app, esc, img, fmt, A, S }) {
  const D = difficulty(A, S, { esc });
  const loot = A.loot.filter(i => i.screenshot || i.icon);
  const kinds = [['tutto', 'Tutto', () => true], ['armi', 'Armi', i => i.itemType === 3], ['armature', 'Armature', i => i.itemType === 2], ['altro', 'Altro', i => i.itemType !== 3 && i.itemType !== 2]]
    .filter(([, , f]) => loot.some(f));
  const first = loot.find(i => i.tier === 6 && i.screenshot) || loot.find(i => i.screenshot) || loot[0];
  $app.innerHTML = `<article class="tr ac ac-arm">${bg(S.art, img)}
    <header class="ac-arm-h">${crumbs(A, esc)}
      <div><p class="tr-label">${esc(A.type?.name || 'Attività')}${A.place ? ` · ${esc(A.place)}` : ''}</p><h1 class="tr-title">${esc(A.base)}</h1></div>
      ${S.statList}</header>
    ${first ? `<section class="ac-ped">
      <div class="ac-ped-shot"><img alt=""></div>
      <div class="ac-ped-txt" aria-live="polite"></div>
    </section>
    <nav class="ac-kinds">${kinds.map(([id, label], i) => `<button type="button" data-k="${id}"${i ? '' : ' class="on"'}>${label}</button>`).join('')}<span class="tr-note">${fmt(loot.length)} oggetti dal bottino</span></nav>
    <div class="ac-strip">${loot.map(i => `<button type="button" data-id="${i.id}" class="${i.tier === 6 ? 'exo' : ''}" title="${esc(i.name)}">${i.icon ? `<img src="${img(i.icon)}" alt="" loading="lazy">` : ''}${i.watermark ? `<img class="wm" src="${img(i.watermark)}" alt="" loading="lazy">` : ''}</button>`).join('')}</div>` : ''}
    <section class="ac-sec"><h2 class="ac-h">Difficoltà</h2>${D.html}</section>
    ${S.triumphs ? `<section class="ac-sec"><h2 class="ac-h">Trionfi <small>${fmt(A.triumphs.records.length)}</small>${S.triHead}</h2>${S.triumphs}</section>` : ''}
  </article>`;
  D.wire($app);
  if (!first) return;
  const shot = $app.querySelector('.ac-ped-shot img'), txt = $app.querySelector('.ac-ped-txt'), strip = $app.querySelector('.ac-strip');
  const pick = (i) => {
    strip.querySelectorAll('.on').forEach(x => x.classList.remove('on'));
    strip.querySelector(`[data-id="${i.id}"]`)?.classList.add('on');
    shot.classList.add('swap');
    setTimeout(() => { shot.src = img(i.screenshot || i.icon); shot.classList.toggle('icon-only', !i.screenshot); shot.onload = () => shot.classList.remove('swap'); }, 150);
    txt.innerHTML = `<p class="tr-label">${esc(i.type)}${i.tier === 6 ? ' · Esotico' : ''}</p><h2${i.tier === 6 ? ' class="exo"' : ''}>${esc(i.name)}</h2>${i.flavor ? `<q>${esc(i.flavor)}</q>` : ''}
      <a class="ac-more" href="#/d/DestinyInventoryItemDefinition/${i.id}">Apri la scheda →</a>`;
  };
  pick(first);
  strip.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) pick(loot.find(i => i.id === b.dataset.id)); });
  $app.querySelectorAll('.ac-kinds button').forEach(b => b.addEventListener('click', () => {
    $app.querySelectorAll('.ac-kinds button').forEach(x => x.classList.toggle('on', x === b));
    const f = kinds.find(k => k[0] === b.dataset.k)[2];
    strip.querySelectorAll('button').forEach(x => { x.hidden = !f(loot.find(i => i.id === x.dataset.id)); });
  }));
}
