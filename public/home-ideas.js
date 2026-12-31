import { fusione, wireFusion } from './home-fusion.js';
// Dati e pezzi comuni della home, più le vecchie proposte tenute per confronto.
//   #/w/home-palco      cosa gioco: le incursioni della settimana riempiono lo schermo
//   #/w/home-direttore  cosa esploro: le sezioni sono pianeti, grandi quanto quello che contengono
//   #/w/home-scadenze   cosa scade: tutto in ordine di urgenza
//   #/ (home-fusione)   la home vera (home-fusion.js)
const VIEWS = { 'home-fusione': fusione, 'home-palco': palco, 'home-direttore': direttore, 'home-scadenze': scadenze };
export const isHomeIdea = (v) => v in VIEWS;

const SHOT = (id) => `/common/destiny2_content/screenshots/${id}.jpg`;
const PGCR = (n) => `/img/destiny_content/pgcr/${n}.jpg`;
// x in percentuale, y e d (diametro) in pixel: posizione nella carta del Direttore. op = punto dell'immagine da tenere al centro.
export const PLACES = [
  { id: 'armi', g: 0, ic: 'armi', name: 'Armi', href: '#/s/armi', art: SHOT('3141979346'), x: 10, y: 330, d: 204, say: 'Statistiche, perk possibili e schemi di creazione di ogni arma.' },
  { id: 'estetica', g: 0, ic: 'estetica', name: 'Estetica', href: '#/s/estetica', art: SHOT('1326263069'), op: '70%', x: 25.5, y: 610, d: 350, say: 'Decori, shader, emote, navi, astori, spettri, emblemi e mosse finali.' },
  { id: 'sottoclassi', g: 0, ic: 'altro', name: 'Sottoclassi', href: '#/s/sottoclassi', art: SHOT('2240888816'), op: '60%', x: 42.5, y: 735, d: 122, say: 'Super, aspetti, frammenti e abilità di ogni classe.' },
  { id: 'armature', g: 0, ic: 'armature', name: 'Armature', href: '#/s/armature', art: SHOT('89619507'), op: '76%', x: 44, y: 425, d: 236, say: 'Pezzi per Titano, Cacciatore e Stregone, esotici compresi.' },
  { id: 'sfide', g: 1, ic: 'trionfi', name: 'Sfide', href: '#/sfide', x: 10, y: 850, d: 104, say: 'Build a caso e percorsi a tappe, quando non sai cosa fare.' },
  { id: 'builder', g: 1, ic: 'builder', name: 'Builder', href: '#/b', x: 27, y: 305, d: 104, say: 'Componi una build e condividila.' },
  { id: 'sinergie', g: 1, ic: 'sinergie', name: 'Sinergie', href: '#/k', x: 61, y: 318, d: 96, say: 'Le parole chiave e come si combinano tra loro.' },
  { id: 'mappe', g: 2, ic: 'attivita', name: 'Mappe', href: '#/mappe', art: PGCR('europa-raid-deep-stone-crypt'), op: '50%', x: 63, y: 605, d: 150, say: 'Zone, collezionabili e venditori sulle mappe del gioco.' },
  { id: 'attivita', g: 2, ic: 'attivita', name: 'Attività', href: '#/s/attivita', art: PGCR('vault_of_glass'), op: '50%', x: 78.5, y: 400, d: 186, say: 'Assalti, incursioni, segrete e Crogiolo, con i loro modificatori.' },
  { id: 'valute', g: 2, ic: 'valute', name: 'Valute', href: '#/s/valute', x: 93, y: 345, d: 88, say: 'Cosa serve per potenziare e creare, e dove si trova.' },
  { id: 'altro', g: 2, ic: 'tabelle', name: 'Altro', href: '#/s/altro', x: 91.5, y: 610, d: 152, say: 'Missioni, taglie, consumabili e artefatti stagionali.' },
  { id: 'lore', g: 2, ic: 'lore', name: 'Lore', href: '#/t/lore', art: PGCR('raid_garden_of_salvation'), op: '50%', x: 78.5, y: 680, d: 132, say: 'I libri di lore, pagina per pagina, da leggere con calma.' },
  { id: 'titoli', g: 3, ic: 'titoli', name: 'Titoli', href: '#/t/trionfi?tab=titoli', x: 41.5, y: 945, d: 92, say: 'I sigilli e i trionfi che servono per sbloccare ogni titolo.' },
  { id: 'trionfi', g: 3, ic: 'trionfi', name: 'Trionfi', href: '#/t/trionfi', art: PGCR('raid_kings_fall'), op: '50%', x: 56, y: 880, d: 150, say: 'Tutti i trionfi attivi e storici, con obiettivi e ricompense.' },
  { id: 'collezioni', g: 3, ic: 'collezioni', name: 'Distintivi e medaglie', href: '#/collezioni', x: 71, y: 920, d: 108, say: 'Distintivi, catalizzatori, medaglie, manufatti e modifiche: cosa hai e cosa ti manca.' },
];
// Fondali per le sezioni che nella carta del Direttore hanno solo l'icona.
const EXTRA = { sfide: PGCR('raid_gateways'), builder: SHOT('2966741808'), sinergie: SHOT('2328211300'), valute: PGCR('raid_root_of_nightmares'), altro: PGCR('raid_crotas_end'), titoli: PGCR('raid_beanstalk'), collezioni: PGCR('raid_splinter') };

export async function viewHomeIdea(id, ctx) {
  const { api, $app, stale } = ctx;
  let charId = '';
  const home = id === 'home-fusione';
  const [S, status, exo, t, logged, news] = await Promise.all([
    ctx.sections(), api('status'),
    home ? null : api('section/armi?tab=armi&tier=6').catch(() => ({ total: 0, rows: [] })),
    api('today').catch(() => ({})), ctx.logged(),
    home ? api('notizie').catch(() => []) : null,
  ]);
  const draw = async () => {
    const mine = logged && id !== 'home-fusione' ? /* la home è uguale per tutti */ await api(`me/today${charId ? `?c=${encodeURIComponent(charId)}` : ''}`).catch(() => null) : null;
    if (stale()) return;
    const me = mine?.character ? mine : null, raids = t.raids || [];
    const d = { ...ctx, S, status, exo, t, me, logged, news, main: raids.filter(r => r.featured), rest: raids.filter(r => !r.featured),
      count: (p) => S.counts[p.id] ?? null, week: (r) => me?.weekly[r.milestone] };
    const y = window.scrollY;
    $app.innerHTML = `${ctx.gradient}<div class="hi${id === 'home-fusione' ? ' hf' : ''}">${ctx.hero(status)}${VIEWS[id](d)}${id === 'home-fusione' ? '' : ending(d)}</div>`;
    window.scrollTo(0, y);
    $app.querySelectorAll('[data-char]').forEach(b => { b.onclick = () => { charId = b.dataset.char; draw(); }; });
    $app.querySelectorAll('[data-find]').forEach(b => { b.onclick = ctx.focusSearch; });
    // Alcune icone di attività vecchie non esistono più sui server di Bungie: al loro posto l'icona del sito.
    $app.querySelectorAll('.hd-todo img').forEach(i => { i.onerror = () => { i.outerHTML = `<i class="no">${ctx.homeIcon('attivita')}</i>`; }; });
    WIRE[id]($app.querySelector('.hi'), d);
    ctx.challenges.homeBox();
  };
  await draw();
}

// ---------- pezzi comuni ----------
export const chars = ({ me, esc }) => me?.characters.length > 1 ? `<div class="hi-chars">${me.characters.map(c =>
  `<button type="button" data-char="${c.id}" aria-pressed="${c.id === me.character}">${esc(c.className)}</button>`).join('')}</div>` : '';
export const demoNote = ({ me }) => me?.demo ? ' Profilo di prova: i progressi sono finti.' : '';
export const login = ({ logged }) => logged ? '' : '<p style="margin-top:32px"><a class="hi-go" href="#/me">Accedi con Bungie per vedere i tuoi progressi</a></p>';
export const act = (d, r) => d.defLink('DestinyActivityDefinition', r.activity);
const seg = (w) => w?.phases.total ? `<div class="hi-seg" aria-hidden="true">${Array.from({ length: w.phases.total }, (_, i) => `<i${i < w.phases.done ? ' class="y"' : ''}></i>`).join('')}</div>` : '';
const state = (w) => !w ? '' : w.challenges.total && w.challenges.done === w.challenges.total ? 'Sfida completata'
  : w.phases.total ? `${w.phases.done} di ${w.phases.total} fasi completate` : '';
export const quests = ({ me, until }) => !me ? [] : [
  ...me.ready.map(p => ({ ...p, say: 'Pronta da riscuotere', hot: true })),
  ...me.expiring.map(p => ({ ...p, say: `Scade tra ${until(p.expires)}`, hot: true })),
  ...me.almost.map(p => ({ ...p, say: 'Quasi finita' })),
];
export const steps = (p, fmt) => { const o = p.objectives.find(x => !x.complete) || p.objectives[0]; return o ? `${fmt(o.progress)} di ${fmt(o.total)}` : ''; };
export const goods = (d) => {
  const own = new Set(d.me?.owned || []);
  return (d.t.xur?.items || []).map(it => {
    const gear = d.me && [2, 3].includes(it.itemType), have = gear && own.has(it.name);
    return `<a class="${have ? 'have' : ''}" href="${d.defLink(d.ITEM_TBL, it.hash)}"><img src="${d.img(it.icon)}" alt="" loading="lazy"><b>${d.esc(it.name)}</b>
      <small>${d.esc(it.classType < 3 ? d.CLASSES[it.classType] : it.type)}${gear ? (have ? ', ce l’hai' : ', <span class="miss">ti manca</span>') : ''}<br>${d.priceOf(it)}</small></a>`;
  }).join('');
};
const xurSay = ({ t, until, whenIt }) => t.xur.here ? `È alla Torre ancora per ${until(t.xur.change)}.` : `Torna tra ${until(t.xur.change)}, ${whenIt(t.xur.change)}.`;
const xurBand = (d) => d.t.xur ? `<section class="hi-xur hi-pad"><div><h2 class="big">Xûr</h2><p>${xurSay(d)}</p></div><div class="hi-goods">${d.t.xur.here ? goods(d) : ''}</div></section>` : '';
export const acts = (d) => {
  const l = d.me?.activities || [], todo = l.filter(a => !a.done), done = l.length - todo.length;
  if (!l.length) return '';
  return `<div class="hi-acts">${todo.map(a => `<a href="${act(d, a)}"><b>${d.esc(a.name)}</b><span>${d.esc(a.type)}${a.focused ? ', in evidenza' : ''}</span>
    <div class="hi-rw">${a.rewards.map(r => `<img src="${d.img(r.icon)}" alt="${d.esc(r.name)}" title="${d.esc(r.name)}" loading="lazy">`).join('')}</div></a>`).join('')}</div>
    ${done ? `<p>${done === 1 ? 'Un’altra è già fatta' : `Altre ${done} sono già fatte`}.</p>` : ''}`;
};
const ending = ({ status, fmt }) => `<section class="hi-end hi-pad"><div id="homeSfide"></div><div><h2>Dove stiamo andando</h2>
  <p>Un compagno che parte da quello che hai già: guarda il tuo Guardiano e ti aiuta a mettere insieme una build che puoi giocare davvero.</p>
  <p>${fmt(status.total)} definizioni dal manifest di Bungie, aggiornate il ${new Date(status.builtAt).toLocaleDateString('it-IT', { dateStyle: 'long' })}.</p></div></section>`;

// ---------- 1. palco ----------
export function raidPicker(d, lead) {
  const all = [...d.main, ...d.rest], pick = (r) => `<button type="button" data-raid="${all.indexOf(r)}">${d.esc(r.name)}</button>`;
  return `<div><p class="hp-lead">${lead}</p><div class="hp-names">${d.main.map(pick).join('')}</div></div>
    <div><div class="hp-info"></div><div class="hp-rest">${d.rest.map(pick).join('')}</div></div>`;
}
function palco(d) {
  const { esc, img, t, until, whenIt, fmt } = d, q = quests(d), all = [...d.main, ...d.rest];
  return `${all.length ? `<section class="hp-stage hi-pad" aria-label="Incursioni della settimana">
      <div class="hp-bg" aria-hidden="true">${all.map(r => `<img src="${img(r.image)}" alt="">`).join('')}</div>
      ${raidPicker(d, `Sfide settimanali: hai ancora ${until(t.resets.weekly)}, fino a ${whenIt(t.resets.weekly)}.`)}
    </section>` : ''}
    <section class="hp-day hi-pad"><div class="hi-head"><div><h2 class="big">La tua giornata</h2><p>${t.resets ? `Il reset giornaliero è tra ${until(t.resets.daily)}.` : ''}${demoNote(d)}</p></div>${chars(d)}</div>${login(d)}
      ${q.length ? `<div class="hp-q">${q.map(p => `<a href="${d.defLink(d.ITEM_TBL, p.hash)}"><img src="${img(p.icon)}" alt=""><span><small${p.hot ? ' class="hot"' : ''}>${p.say}</small><b>${esc(p.name)}</b><small>${steps(p, fmt)}</small></span><span class="hi-bar"><i style="width:${Math.min(100, p.ratio * 100)}%"></i></span></a>`).join('')}</div>` : ''}
      ${acts(d)}</section>
    ${xurBand(d)}
    <section class="hp-index"><div class="hp-list"><h2 class="big">Esplora</h2><nav aria-label="Tutte le sezioni">${PLACES.map((p, i) => `<a href="${p.href}" data-place="${i}">${p.name}${d.count(p) != null ? `<small>${fmt(d.count(p))}</small>` : ''}</a>`).join('')}</nav></div>
      <div class="hp-art" aria-hidden="true">${PLACES.map(p => `<img loading="lazy" src="${d.img(p.art || EXTRA[p.id])}" alt="" style="object-position:${p.op || '80%'} 50%">`).join('')}<p></p></div></section>`;
}

// ---------- 2. direttore ----------
export function starMap(d) {
  const { img, fmt } = d, todo = (d.me?.activities || []).filter(a => !a.done);
  const lines = [0, 1, 2, 3].map(g => `<path data-g="${g}" d="M${PLACES.filter(p => p.g === g).map(p => `${p.x} ${p.y}`).join('L')}"/>`).join('');
  // Sotto Attività, al posto del totale, quante ne restano da fare.
  const under = (p) => p.id === 'attivita' && todo.length ? `<small class="sig">${todo.length} in evidenza da fare</small>` : d.count(p) != null ? `<small>${fmt(d.count(p))}</small>` : '';
  return `<section class="hd-stage" aria-label="Tutte le sezioni"><div class="hd-tint" aria-hidden="true"></div><canvas aria-hidden="true"></canvas>
      <svg class="hd-lines" viewBox="0 0 100 1080" preserveAspectRatio="none" aria-hidden="true">${lines}</svg>
      <div class="hd-title"><h2 class="big">Dove andiamo?</h2><p>I pianeti più grandi contengono più cose.</p></div>
      ${PLACES.map((p, i) => `<a class="hd-p" href="${p.href}" data-place="${i}" style="--x:${p.x};--y:${p.y};--d:${p.d};--op:${p.op || '82%'}"><span class="hd-disc">${p.art ? `<img src="${d.img(p.art)}" alt="">` : d.homeIcon(p.ic)}</span>
        <span class="hd-name">${p.name}${under(p)}</span></a>`).join('')}
    </section>`;
}
function direttore(d) {
  const { esc, img, t, until, whenIt, fmt, me } = d, q = quests(d), todo = (me?.activities || []).filter(a => !a.done);
  return `${starMap(d)}
    <section class="hd-day hi-pad"><div class="hi-head"><div><h2 class="big">Cosa faccio oggi</h2><p>${t.resets ? `Reset giornaliero tra ${until(t.resets.daily)}, settimanale ${whenIt(t.resets.weekly)}.` : ''}${demoNote(d)}</p></div>${chars(d)}</div>
      <div><h3>Incursioni con sfida</h3>${d.main.map(r => `<a class="hd-raid" href="${act(d, r)}"><img src="${img(r.image)}" alt="" loading="lazy"><b>${esc(r.name)}</b><span>${state(d.week(r)) || esc(r.challenges[0] || '')}</span></a>`).join('')}</div>
      <div class="hd-todo"><h3>I tuoi prossimi passi</h3>${login(d)}
        ${q.map(p => `<a href="${d.defLink(d.ITEM_TBL, p.hash)}"><img src="${img(p.icon)}" alt=""><span><b>${esc(p.name)}</b><small>${p.hot ? `<em>${p.say}</em>` : p.say}</small></span><small>${steps(p, fmt)}</small></a>`).join('')}
        ${todo.slice(0, 5).map(a => `<a href="${act(d, a)}">${a.icon ? `<img src="${img(a.icon)}" alt="">` : `<i class="no">${d.homeIcon('attivita')}</i>`}<span><b>${esc(a.name)}</b><small>${esc(a.type)}</small></span><small>${a.rewards.length ? `${a.rewards.length} ricompense` : ''}</small></a>`).join('')}</div>
    </section>${xurBand(d)}`;
}

// ---------- 3. scadenze ----------
// Tempo scritto per esteso, per i titoli grandi: "1 giorno 3 ore".
const longTime = (iso) => {
  const h = Math.max(0, Math.floor((new Date(iso) - Date.now()) / 36e5)), g = Math.floor(h / 24), o = h % 24;
  return [g ? `${g} ${g === 1 ? 'giorno' : 'giorni'}` : '', o || !g ? `${o} ${o === 1 ? 'ora' : 'ore'}` : ''].filter(Boolean).join(' ');
};
function scadenze(d) {
  const { esc, img, t, until, whenIt, fmt, me, ARROW } = d, now = [...(me?.ready || []), ...(me?.almost || [])], soon = me?.expiring || [];
  const left = t.resets ? Math.max(0, Math.min(100, (new Date(t.resets.weekly) - Date.now()) / 6048e5 * 100)) : 0;
  const next = soon[0]?.expires || t.resets?.daily;
  const row = (p, say, end) => `<a href="${d.defLink(d.ITEM_TBL, p.hash)}"><img src="${img(p.icon)}" alt=""><span><b>${esc(p.name)}</b><span>${say}</span></span>${end}</a>`;
  return `${now.length ? `<section class="hs-b hs-1 hi-pad"><div><h2 class="big">Subito</h2><p>${me.ready.length ? 'C’è una ricompensa che ti aspetta.' : 'Ti manca pochissimo.'}${demoNote(d)}</p></div>
      <div class="hs-l">${now.map(p => row(p, p.ready ? 'Pronta da riscuotere' : `Quasi finita, ${steps(p, fmt)}`, p.ready ? ARROW : `<strong>${Math.round(p.ratio * 100)}%</strong>`)).join('')}</div></section>` : ''}
    ${next ? `<section class="hs-b hs-2 hi-pad"><div><h2 class="big" data-clock="${next}">${until(next)}</h2><p>${soon.length ? 'Poi questa impresa scade.' : 'Poi c’è il reset giornaliero.'}</p></div>
      <div class="hs-l">${soon.map(p => row(p, `Scade ${whenIt(p.expires)}`, `<strong>${steps(p, fmt).replace(' di ', '/')}</strong>`)).join('')}${login(d)}${soon.length && t.resets ? `<p style="margin-top:22px">Il reset giornaliero è tra ${until(t.resets.daily)}.</p>` : ''}</div></section>` : ''}
    ${t.resets ? `<section class="hs-b hs-3 hi-pad"><div><h2 class="big">${longTime(t.resets.weekly)}</h2></div><div><p style="max-width:46ch">Poi c’è il reset settimanale: le sfide delle incursioni ricominciano${t.xur?.here ? ' e Xûr se ne va' : ''}.</p></div>
      <div class="hs-week"><i style="--w:${left}%"></i><p>Resta il ${Math.round(left)}% della settimana, fino a ${whenIt(t.resets.weekly)}.</p></div>
      <div class="hs-raids">${d.main.map(r => `<a href="${act(d, r)}"><img src="${img(r.image)}" alt="" loading="lazy"><b>${esc(r.name)}</b>${seg(d.week(r))}<small>${state(d.week(r)) || esc(r.challenges[0] || '')}</small></a>`).join('')}</div>
      ${t.xur?.here ? `<h3>Xûr alla Torre</h3><div class="hi-goods">${goods(d)}</div>` : ''}</section>` : ''}
    ${me?.activities.length ? `<section class="hs-more hi-pad"><div class="hi-head"><h2 class="big">Ricompense in evidenza</h2>${chars(d)}</div>${acts(d)}</section>` : ''}
    ${d.exo.rows.length ? `<section class="hs-wall"><div class="hs-grid">${d.exo.rows.filter(x => x.image).slice(0, 16).map(e => `<a href="${d.defLink(e.tbl, e.id)}"><img loading="lazy" src="${img(e.image)}" alt=""><span>${esc(e.base_name || e.name)}</span></a>`).join('')}</div>
      <div class="hs-cap"><h2 class="big">${fmt(d.exo.total)} armi esotiche</h2><p>Muovi la luce per trovare la tua.</p><a class="hi-go" href="#/s/armi?tab=armi&tier=6">Vedile tutte ${ARROW}</a></div></section>` : ''}
    <section class="hs-find hi-pad"><button class="hs-ask" type="button" data-find><span>Cosa stai cercando?</span><kbd>/</kbd></button>
      <p class="hs-run">${PLACES.map(p => `<a href="${p.href}">${p.name}${d.count(p) != null ? `<small>${fmt(d.count(p))}</small>` : ''}</a>`).join(' ')}</p></section>`;
}

// ---------- interazioni ----------
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const each = (root, sel, fn) => root.querySelectorAll(sel).forEach(fn);
export function wireRaids(root, d, onShow, start = 0) {
  const all = [...d.main, ...d.rest], info = root.querySelector('.hp-info');
  const show = (i) => {
    const r = all[i], w = d.week(r);
    each(root, '[data-raid]', b => b.setAttribute('aria-pressed', +b.dataset.raid === i));
    onShow(i);
    info.innerHTML = `<div><h3>${d.esc(r.description)}</h3><p>${d.esc(r.challenges[0] || 'Nessuna sfida settimanale per questa incursione.')}</p>${seg(w)}<small>${state(w)}</small></div>
      <a class="hi-go" href="${act(d, r)}">Apri l’incursione ${d.ARROW}</a>`;
  };
  if (all.length) show(start);
  each(root, '[data-raid]', b => { b.onclick = b.onfocus = b.onpointerenter = () => show(+b.dataset.raid); });
}
export function wireMap(root) {
  const st = root.querySelector('.hd-stage'), say = st.querySelector('.hd-title p'), tint = st.querySelector('.hd-tint'), rest = say.textContent;
  const set = (i) => {
    const p = PLACES[i];
    st.classList.toggle('pick', !!p);
    each(st, '.hd-p', a => a.classList.toggle('on', +a.dataset.place === i));
    each(st, 'path[data-g]', l => l.classList.toggle('on', p?.g === +l.dataset.g));
    say.textContent = p ? p.say : rest;
    tint.classList.toggle('on', !!p?.art);
    if (p?.art) tint.innerHTML = `<img src="${st.querySelector(`[data-place="${i}"] img`).src}" alt="">`;
  };
  each(st, '.hd-p', a => { a.onpointerenter = a.onfocus = () => set(+a.dataset.place); a.onpointerleave = a.onblur = () => set(-1); });
  // La carta segue il mouse: i pianeti grandi, più vicini, si spostano di più.
  let raf = 0, x = 0, y = 0, tx = 0, ty = 0;
  const move = () => {
    x += (tx - x) * .08; y += (ty - y) * .08;
    st.style.setProperty('--tx', x.toFixed(4)); st.style.setProperty('--ty', y.toFixed(4));
    raf = Math.abs(tx - x) + Math.abs(ty - y) > .002 ? requestAnimationFrame(move) : 0;
  };
  st.onpointermove = (e) => {
    if (calm.matches || e.pointerType === 'touch') return;
    const b = st.getBoundingClientRect();
    tx = .5 - (e.clientX - b.left) / b.width; ty = .5 - (e.clientY - b.top) / b.height;
    raf ||= requestAnimationFrame(move);
  };
  // Stelle: sempre le stesse, così la carta non cambia a ogni visita.
  const cv = st.querySelector('canvas'), w = cv.width = st.clientWidth || 1512, h = cv.height = 1080, c = cv.getContext('2d');
  let s = 7;
  const rnd = () => (s = s * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < 420; i++) {
    c.globalAlpha = .15 + rnd() * .6; c.fillStyle = '#cfeaff';
    const k = rnd() < .06 ? 2.4 : 1.1;
    c.fillRect(rnd() * w, rnd() * h, k, k);
  }
}
const WIRE = {
  'home-palco'(root, d) {
    const bg = root.querySelectorAll('.hp-bg img');
    wireRaids(root, d, (i) => bg.forEach((m, k) => m.classList.toggle('on', k === i)));
    const art = root.querySelectorAll('.hp-art img'), say = root.querySelector('.hp-art p');
    const place = (i) => {
      each(root, '[data-place]', a => a.classList.toggle('on', +a.dataset.place === i));
      art.forEach((m, k) => m.classList.toggle('on', k === i));
      say.textContent = PLACES[i].say;
    };
    place(0);
    each(root, '[data-place]', a => { a.onpointerenter = a.onfocus = () => place(+a.dataset.place); });
  },
  'home-direttore': wireMap,
  'home-fusione': wireFusion,
  'home-scadenze'(root) {
    const wall = root.querySelector('.hs-wall');
    if (wall) wall.onpointermove = (e) => {
      const b = wall.getBoundingClientRect();
      wall.style.setProperty('--mx', `${e.clientX - b.left}px`); wall.style.setProperty('--my', `${e.clientY - b.top}px`);
    };
    const clock = root.querySelector('[data-clock]');
    if (!clock) return;
    const tick = () => {
      if (!clock.isConnected) return clearInterval(timer);
      const s = Math.max(0, Math.floor((new Date(clock.dataset.clock) - Date.now()) / 1000));
      clock.textContent = [s / 3600, s / 60 % 60, s % 60].map(n => String(Math.floor(n)).padStart(2, '0')).join(':');
    };
    const timer = setInterval(tick, 1000);
    tick();
  },
};
