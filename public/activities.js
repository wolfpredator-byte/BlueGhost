// The activities list (#/s/attivita), shaped like a console dashboard: one big featured activity over
// full-screen art, then a row of art cards for each mode (raids, dungeons, strikes, Crucible…). Hovering or
// moving onto a card with the arrow keys puts it in the hero. Reads api attivita-hub.
// A "Questa settimana" row comes first (api attivita-settimana): the Nightfall and the player's featured
// activities when signed in, and the raids with a weekly challenge; the hero opens on the first of them.
// The search in the hero finds any activity (?q=, kept in the address); each row ends in a "Vedi tutte"
// card that opens the mode's own page with every activity in it (?modo=<id>).
let hubCache = null;
const modeCache = new Map();

const link = (a) => `#/d/DestinyActivityDefinition/${a.hash}`;
const light = (a) => (a.light ? `<span class="ah-light">${a.light}</span>` : '');

export async function viewActivities(params, ctx) {
  const mode = params.get('modo');
  return mode ? modePage(mode, ctx) : dashboard(params.get('q') || '', ctx);
}

// One card. items[i] holds what the hero shows for it.
function tile(a, i, kicker, esc, img) {
  return `<a class="ah-tile" href="${link(a)}" data-i="${i}">
    <img src="${img(a.art)}" alt="" loading="lazy">${kicker ? `<span class="kicker">${esc(kicker)}</span>` : ''}<b>${esc(a.name)}</b>${a.done ? '<span class="ah-done">Completata</span>' : light(a)}</a>`;
}

// ---------- dashboard ----------
async function dashboard(q0, { $app, api, esc, img, stale }) {
  const [H, W] = await Promise.all([hubCache || api('attivita-hub'), api('attivita-settimana').catch(() => null)]);
  hubCache = H;
  if (stale()) return;
  const G = [...H.groups];
  if (W?.activities?.length) G.unshift({ id: 'settimana', label: 'Questa settimana', tag: 'In evidenza', week: true, reset: W.reset,
    blurb: 'Le attività in rotazione fino al prossimo reset settimanale.', count: W.activities.length, activities: W.activities });
  const items = [];
  const rows = G.map(g => `<section class="ah-row${g.week ? ' week' : ''}">
      <h2>${g.icon ? `<img src="${img(g.icon)}" alt="">` : ''}${g.week ? esc(g.label) : `<a href="#/s/attivita?modo=${g.id}">${esc(g.label)}</a>`}${g.week ? (g.reset ? `<small class="reset">Reset tra ${until(g.reset)}</small>` : '') : `<small>${g.count}</small>`}</h2>
      <div class="ah-track">${g.activities.map(a => tile(a, items.push({ a, g }) - 1, g.week ? a.tag : '', esc, img)).join('')}${!g.week && g.count > g.activities.length
        ? `<a class="ah-tile ah-more" href="#/s/attivita?modo=${g.id}"><span>Vedi tutte</span><b>${g.count}</b><small>${esc(g.label)}</small></a>` : ''}</div></section>`).join('');
  const first = items[0].a;
  $app.innerHTML = `<div class="ah">
    <div class="ah-bg"><img src="${img(first.art)}" data-src="${first.art}" alt=""></div>
    <label class="ah-search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg>
      <input type="search" placeholder="Cerca un'attività o un luogo…" aria-label="Cerca un'attività" value="${esc(q0)}" autocomplete="off"></label>
    ${heroHtml()}
    <div class="ah-rows">${rows}</div>
    <section class="ah-results" hidden></section>
    ${keysHtml()}
  </div>`;
  const root = $app.querySelector('.ah'), show = heroOf(root, img, esc);
  const rowsEl = root.querySelector('.ah-rows'), res = root.querySelector('.ah-results'), input = root.querySelector('.ah-search input');
  let list = items;
  const pick = (t) => { const it = list[+t.dataset.i]; if (it) show(t, it.a, it.g); };
  root.addEventListener('mouseover', (e) => { const t = e.target.closest('.ah-tile[data-i]'); if (t) pick(t); });
  root.addEventListener('focusin', (e) => { const t = e.target.closest('.ah-tile[data-i]'); if (t) pick(t); });
  controller(root);

  // Search: results replace the rows while there is text; the address keeps the query for Back.
  let timer = 0, seq = 0;
  const search = async () => {
    const q = input.value.trim();
    history.replaceState(null, '', q ? `#/s/attivita?q=${encodeURIComponent(q)}` : '#/s/attivita');
    if (q.length < 2) {
      res.hidden = true; rowsEl.hidden = false; list = items;
      return;
    }
    const n = ++seq, R = await api(`attivita-hub?q=${encodeURIComponent(q)}`).catch(() => null);
    if (n !== seq || !document.body.contains(root)) return;
    const found = (R?.activities || []).map(a => ({ a, g: { label: a.tag, tag: a.tag, blurb: '' } }));
    list = found;
    rowsEl.hidden = true; res.hidden = false;
    res.innerHTML = found.length
      ? `<h2>${R.total} ${R.total === 1 ? 'attività' : 'attività'} per «${esc(q)}»${R.total > found.length ? `<small>prime ${found.length}</small>` : ''}</h2>
        <div class="ah-grid">${found.map((it, i) => tile(it.a, i, it.a.tag, esc, img)).join('')}</div>`
      : `<p class="ah-none">Nessuna attività per «${esc(q)}».</p>`;
    const t = res.querySelector('.ah-tile');
    if (t) pick(t);
  };
  input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(search, 180); });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { input.value = ''; search(); }
    if (e.key === 'ArrowDown') { e.preventDefault(); root.querySelector(`${res.hidden ? '.ah-rows' : '.ah-results'} .ah-tile`)?.focus(); }
  });
  pick(root.querySelector('.ah-tile[data-i="0"]'));
  if (q0) search();
}

// ---------- one mode, every activity ----------
async function modePage(id, { $app, api, esc, img, stale }) {
  const M = modeCache.get(id) || await api(`attivita-hub/${encodeURIComponent(id)}`).catch(() => null);
  if (stale()) return;
  if (!M) return location.replace('#/s/attivita');
  modeCache.set(id, M);
  // Story comes split by campaign; the other modes are one grid.
  const sections = M.sections || [{ activities: M.activities }];
  const items = [];
  const grids = sections.map((s, k) => `<section class="ah-sec"${s.label ? ` id="ah-sec-${k}"` : ''}>
      ${s.label ? `<h2><span>${esc(s.sub)}</span>${esc(s.label)}<small>${s.activities.length}</small></h2>` : ''}
      <div class="ah-grid">${s.activities.map(a => tile(a, items.push({ a, g: M }) - 1, a.place, esc, img)).join('')}</div></section>`).join('');
  const chips = M.sections ? `<nav class="ah-chips">${M.sections.map((s, k) => `<a href="#" data-k="${k}"><span>${esc(s.sub)}</span>${esc(s.label)}</a>`).join('')}</nav>` : '';
  $app.innerHTML = `<div class="ah ah-mode">
    <div class="ah-bg"><img src="${img(M.art)}" data-src="${M.art}" alt=""></div>
    <header class="ah-mhead">
      <nav class="ah-crumbs"><a href="#/s/attivita">Attività</a><i>/</i><span>${esc(M.label)}</span></nav>
      <p class="ah-eye"><span class="ah-tag">${esc(M.tag)}</span></p>
      <h1>${M.icon ? `<img src="${img(M.icon)}" alt="">` : ''}${esc(M.label)}</h1>
      <p class="desc">${esc(M.blurb)}</p>
      <div class="ah-mbar"><b class="count">${M.count} attività</b>
        <label class="ah-search inline"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg>
          <input type="search" placeholder="Filtra in ${esc(M.label)}…" aria-label="Filtra" autocomplete="off"></label></div>
    </header>
    ${chips}
    ${grids}
    <p class="ah-none" hidden>Nessuna attività con questo nome.</p>
    ${keysHtml()}
  </div>`;
  const root = $app.querySelector('.ah'), swap = backdrop(root, img);
  const over = (e) => { const t = e.target.closest('.ah-tile[data-i]'); if (t) swap(items[+t.dataset.i].a.art); };
  root.addEventListener('mouseover', over);
  root.addEventListener('focusin', over);
  root.querySelectorAll('.ah-grid').forEach(g => g.addEventListener('mouseleave', () => swap(M.art)));
  // Campaign chips scroll to their section (plain anchors would change the route).
  root.querySelectorAll('.ah-chips a').forEach(a => a.addEventListener('click', (e) => {
    e.preventDefault();
    const s = root.querySelector(`#ah-sec-${a.dataset.k}`);
    if (s) scrollTo({ top: s.getBoundingClientRect().top + scrollY - 130, behavior: 'smooth' });
  }));
  controller(root);
  const input = root.querySelector('.ah-mbar input'), count = root.querySelector('.count'), none = root.querySelector('.ah-none');
  const fold = (s) => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  input.addEventListener('input', () => {
    const q = fold(input.value.trim());
    let n = 0;
    root.querySelectorAll('.ah-grid .ah-tile').forEach(t => {
      const a = items[+t.dataset.i].a, hit = !q || fold(a.name).includes(q) || fold(a.place).includes(q);
      t.hidden = !hit; n += hit;
    });
    // A campaign with no match disappears, and so does its chip.
    root.querySelectorAll('.ah-sec').forEach((s, k) => {
      const empty = !s.querySelector('.ah-tile:not([hidden])');
      s.hidden = empty;
      const chip = root.querySelector(`.ah-chips a[data-k="${k}"]`);
      if (chip) chip.hidden = empty;
    });
    count.textContent = q ? `${n} di ${M.count}` : `${M.count} attività`;
    none.hidden = n > 0;
  });
}

// ---------- shared ----------
const heroHtml = () => `<section class="ah-hero">
      <p class="ah-eye"><span class="ah-tag"></span><span class="mode"></span></p>
      <h1></h1><p class="desc"></p>
      <div class="meta"></div>
      <a class="ah-launch" href="#">Apri l'attività <kbd>Invio</kbd></a>
    </section>`;
const keysHtml = () => `<div class="ah-keys"><span><kbd>←→</kbd>Scorri</span><span><kbd>↑↓</kbd>Riga</span><span><kbd>Invio</kbd>Apri</span></div>`;

// Puts one activity in the hero and its art behind the page.
function heroOf(root, img, esc) {
  const hero = root.querySelector('.ah-hero'), swap = backdrop(root, img);
  let cur = null;
  return (t, a, g) => {
    if (cur === t) return;
    cur?.classList.remove('on'); cur = t; t.classList.add('on');
    swap(a.art);
    hero.classList.remove('in'); void hero.offsetWidth; hero.classList.add('in');
    hero.querySelector('.ah-tag').textContent = a.tag || g.tag;
    hero.querySelector('.mode').textContent = g.week || a.tag === g.label ? '' : g.label;
    hero.querySelector('h1').textContent = a.name;
    hero.querySelector('.desc').textContent = a.description || g.blurb;
    hero.querySelector('.meta').innerHTML = [a.place && `<span>${esc(a.place)}</span>`, a.light && `<span><i>✦</i>${a.light}</span>`,
      a.variants > 1 && `<span>${a.variants} versioni</span>`, a.done && '<span class="ok">✓ Completata questa settimana</span>'].filter(Boolean).join('');
    hero.querySelector('.ah-launch').href = link(a);
  };
}

// Arrow keys move between cards like a controller, to the nearest visible card in that direction,
// so the same code works for rows and grids. Outside the cards ↑↓ keep scrolling the page;
// ← → step into the cards.
function controller(root) {
  const onKey = (e) => {
    if (!document.body.contains(root)) return removeEventListener('keydown', onKey);
    if (e.target.closest('input, textarea, select')) return;
    const dir = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[e.key];
    if (!dir) return;
    const all = [...root.querySelectorAll('.ah-tile')].filter(t => !t.hidden && t.offsetParent);
    const t = document.activeElement?.closest('.ah-tile');
    if (!t) {
      if (dir[1]) return;
      e.preventDefault();
      return (root.querySelector('.ah-tile.on') || all[0])?.focus();
    }
    e.preventDefault();
    const c = (el) => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
    const [x, y] = c(t);
    let best = null, score = Infinity;
    for (const o of all) {
      if (o === t) continue;
      const [ox, oy] = c(o), dx = ox - x, dy = oy - y;
      const along = dx * dir[0] + dy * dir[1], across = Math.abs(dir[0] ? dy : dx);
      if (along <= 4) continue;
      const s = along + across * 3;
      if (s < score) { score = s; best = o; }
    }
    if (!best) return;
    best.focus({ preventScroll: true });
    best.scrollIntoView({ block: 'center', inline: 'center', behavior: 'smooth' });
  };
  addEventListener('keydown', onKey);
}

// "2g 5h" until the weekly reset.
function until(iso) {
  const ms = Math.max(0, new Date(iso) - Date.now()), h = Math.floor(ms / 3600e3);
  return h >= 24 ? `${Math.floor(h / 24)}g ${h % 24}h` : h ? `${h}h ${Math.floor(ms / 60e3) % 60}m` : `${Math.floor(ms / 60e3)}m`;
}

// Background art that crossfades: the new image fades in over the old one, which is then removed.
function backdrop(root, img) {
  const bg = root.querySelector('.ah-bg');
  let cur = bg.querySelector('img');
  return (src) => {
    if (!src || cur.dataset.src === src) return;
    const n = new Image();
    n.src = img(src); n.dataset.src = src; n.alt = ''; n.style.opacity = 0;
    bg.appendChild(n);
    n.decode().catch(() => {}).then(() => {
      requestAnimationFrame(() => { n.style.opacity = 1; });
      const old = cur; cur = n;
      setTimeout(() => old.remove(), 600);
    });
  };
}
