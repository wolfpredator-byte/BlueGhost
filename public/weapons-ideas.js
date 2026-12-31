// Pagine Armi e Armature: #/s/armi apre sugli elementi e #/s/armature sulle classi; #/s/armi/vuoto o #/s/armature/titano
// è la pagina di un gruppo: vetrina e poi scaffali. Le differenze tra le due sezioni stanno in SEZIONI.
// Gli elenchi completi con i filtri: #/s/armi?tab=armi e #/s/armature?tab=armature (weapons-lists.js).
// Le idee di partenza restano a #/w/vetrina, #/w/scaffali e #/w/elementi.
import { markOwned, modeNav, inMode, keeper, whereBox } from './collections-mode.js';
const ITEM_TBL = 'DestinyInventoryItemDefinition';
const KINETIC = '#dfe8f3';

const VETRINA = ['1364093401', '17096506', '46524085', '3121540812', '3588934839', '2856683562'];

// Scaffali per come si usa l'arma; "first" sono le armi da mettere davanti.
const SCAFFALI = [
  { title: 'Da lontano', say: 'Precisione, archi e ricognizione. Per chi colpisce prima di farsi vedere.',
    types: ['Fucile di precisione', 'Arco da combattimento', 'Fucile da ricognizione'], first: ['3588934839', '1331482397', '3211806999', '1802135586'] },
  { title: 'Faccia a faccia', say: 'Fucili a pompa, mitragliette, spade e falcioni. Tutto si decide in pochi passi.',
    types: ['Fucile a pompa', 'Mitraglietta', 'Spada', 'Falcione'], first: ['46524085', '3110698812'] },
  { title: 'Fuoco pesante', say: 'Razzi, mitragliatrici e fusione lineare. Da tenere per il boss.',
    types: ['Lanciarazzi', 'Mitragliatrice', 'Fucile a fusione lineare'], first: ['17096506', '1363886209', '2399110176'] },
  { title: 'Sempre in mano', say: 'Cannoni portatili, automatici e a impulsi. Le armi con cui passi la serata.',
    types: ['Cannone portatile', 'Fucile automatico', 'Fucile a impulsi'], first: ['1364093401', '2856683562', '3973202132'] },
];

// Nella pagina di un elemento ogni tipo di arma ha il suo scaffale.
const SCAFFALI_ELEMENTO = [
  { title: 'Sempre in mano', say: 'Le armi con cui passi la serata.', types: ['Cannone portatile', 'Fucile automatico', 'Fucile a impulsi', 'Arma da supporto'] },
  { title: 'Da lontano', say: 'Per chi colpisce prima di farsi vedere.', types: ['Fucile di precisione', 'Arco da combattimento', 'Fucile da ricognizione'] },
  { title: 'Faccia a faccia', say: 'Tutto si decide in pochi passi.', types: ['Fucile a pompa', 'Mitraglietta', 'Spada', 'Falcione'] },
  { title: 'Fuoco pesante', say: 'Esplosioni e raffiche, per quando serve fare spazio.', types: ['Lanciarazzi', 'Mitragliatrice', 'Lanciagranate'] },
  { title: 'Energia pura', say: 'Si caricano, si scaldano, sciolgono il bersaglio.', types: ['Fucile a fusione', 'Fucile a fusione lineare', 'Fucile laser'] },
];

// Un'arma simbolo per elemento; dx sposta l'immagine nel pannello chiuso per inquadrarne la parte migliore.
const ELEMENTI = [
  { id: '3373582085', slug: 'cinetico', vetrina: ['1364093401', '46524085', '3973202132', '2856683562', '1331482397', '1802135586'],
    art: '1364093401', dx: '-12vw', say: 'Nessun elemento, solo impatto. Le armi più dirette del gioco.' },
  { id: '2303181850', slug: 'arco', vetrina: ['1345867571', '1234150730', '1912669214', '374573733', '3725585710', '3821409356'],
    art: '1864563948', dx: '-6vw', say: 'Elettricità che salta da un nemico all’altro.' },
  { id: '1847026933', slug: 'solare', vetrina: ['17096506', '2907129557', '2069224589', '3524313097', '1363886209', '3110698812'],
    art: '1363886209', dx: '4vw', say: 'Calore, ustioni ed esplosioni.' },
  { id: '3454344768', slug: 'vuoto', vetrina: ['4124984448', '2208405142', '3588934839', '3580904581', '3886719505', '1047932517'],
    art: '3886719505', dx: '17vw', say: 'Gravità ed energia che indebolisce e consuma.' },
  { id: '151347233', slug: 'stasi', vetrina: ['370712896', '940371471', '3659414143', '1833195496', '3371017761', '603721696'],
    art: '3118061004', dx: '-7vw', say: 'Ghiaccio che rallenta, congela e va in frantumi.' },
  { id: '3949783978', slug: 'telascura', vetrina: ['3121540812', '3284383335', '2910326942', '1481594633', '1441805468', '1736135946'],
    art: '1441805468', dx: '7vw', say: 'Fili verdi che legano, sollevano e sbrogliano.' },
];

const CLASSI = [
  { id: '0', slug: 'titano', name: 'Titano', color: '#ee6a4f', vetrina: ['4258262391', '1203306857', '858758105', '4057875770', '730200061', '53126581'],
    art: '4258262391', dx: '-17cqw', say: 'Regge la linea quando gli altri arretrano. Corazze pesanti e pugni che chiudono la discussione.' },
  { id: '1', slug: 'cacciatore', name: 'Cacciatore', color: '#5cc3e8', vetrina: ['3400283633', '1304266146', '407148246', '2767482390', '3960926756', '2132672800'],
    art: '3400283633', dx: '-17cqw', say: 'Arriva, colpisce, sparisce. Cappucci, lame e nessuna intenzione di farsi trovare.' },
  { id: '2', slug: 'stregone', name: 'Stregone', color: '#f0c04e', vetrina: ['3767088557', '4035625646', '1003391927', '950745251', '1179169099', '994038265'],
    art: '3767088557', dx: '-15cqw', say: 'Studia la Luce, poi la scatena. Vesti lunghe e guanti che bruciano.' },
];

// Gli stessi cinque scaffali per ogni classe: cambiano solo i nomi dei pezzi (casco, cappuccio…), nell'ordine Titano, Cacciatore, Stregone.
export const SCAFFALI_CLASSE = [
  { title: 'Testa', say: 'Quello che vedono per primo.', types: ['Casco', 'Cappuccio', 'Casco'] },
  { title: 'Braccia', say: 'Per granate, pugni e tutto ciò che si lancia.', types: ['Guanti lunghi', 'Morse', 'Guanti'] },
  { title: 'Torace', say: 'Fra te e il prossimo colpo.', types: ['Corazza', 'Casacca', 'Veste'] },
  { title: 'Gambe', say: 'Per arrivare prima, o restare in piedi.', types: ['Schinieri', 'Stivali', 'Gambali'] },
  { title: 'Il segno della classe', say: 'Il pezzo che dice chi sei.', types: ['Marchio dei titani', 'Mantello dei cacciatori', 'Patto degli stregoni'] },
];

export const SEZIONI = {
  armi: { title: 'Armi', nav: 'Elementi', field: 'damage_type_hash', filter: 'dmg', groups: ELEMENTI, open: '3454344768',
    all: (n) => `Tutte le ${n}`, explore: (n) => `Esplora le ${n} armi`, one: 'Scopri quest’arma', find: 'Cerca un’arma', others: 'Altre armi in vetrina' },
  armature: { title: 'Armature', nav: 'Classi', field: 'class_type', filter: 'cls', groups: CLASSI, open: '1',
    all: (n) => `Tutti i ${n} pezzi`, explore: (n) => `Esplora i ${n} pezzi`, one: 'Scopri questo pezzo', find: 'Cerca un’armatura', others: 'Altri pezzi in vetrina' },
};

// Apertura di un elemento: una copia del pannello cresce fino a riempire lo schermo mentre sotto si carica la pagina;
// quando è pronta, il nome vola al posto del titolo e la copia svanisce sull'arma in vetrina.
let flight = null;
const EASE = 'cubic-bezier(.65, 0, .2, 1)';
const wait = (ms) => new Promise(r => setTimeout(r, ms));

function takeOff(panel, hash) {
  flight?.end();
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !panel.animate) { location.hash = hash; return; }
  const html = document.documentElement, W = html.clientWidth, H = window.innerHeight;
  const bar = Math.max(0, document.querySelector('.topbar').getBoundingClientRect().bottom);
  const box = panel.getBoundingClientRect(), art = panel.querySelector('.we-art'), title = panel.querySelector('.we-title h2');
  const fly = document.createElement('div');
  fly.className = `we-fly ${panel.closest('.wx-arm') ? 'wx-arm' : ''}`; fly.setAttribute('aria-hidden', 'true');
  fly.style.cssText = `top:${bar}px;width:${W}px;height:${H - bar}px;--el:${panel.style.getPropertyValue('--el')}`;
  const place = (node, rect) => { node.style.cssText = `left:${rect.left}px;top:${rect.top - bar}px;width:${rect.width}px;height:${rect.height}px`; fly.append(node); return node; };
  const pic = art && place(Object.assign(new Image(), { src: art.src, alt: '', className: 'we-fly-art' }), art.getBoundingClientRect());
  const name = place(Object.assign(document.createElement('b'), { textContent: title.textContent }), title.getBoundingClientRect());
  name.style.width = 'max-content'; name.style.fontSize = getComputedStyle(title).fontSize;
  // La pagina degli elementi resta ferma dietro finché il pannello non l'ha coperta.
  const page = panel.closest('.wx'), at = page.getBoundingClientRect(), ghost = document.createElement('div');
  ghost.className = 'we-ghost'; ghost.setAttribute('aria-hidden', 'true'); ghost.inert = true;
  ghost.style.cssText = `top:${at.top}px;width:${at.width}px;height:${at.height}px`;
  ghost.append(page.cloneNode(true));
  document.body.append(ghost, fly);
  document.body.classList.add('we-flying');
  html.style.scrollbarGutter = 'stable'; // la barra di scorrimento non deve sparire e spostare tutto a metà volo
  const grow = { duration: 620, easing: EASE, fill: 'both' };
  const clip = [box.top - bar, W - box.right, H - box.bottom, box.left].map(v => `${Math.max(0, v)}px`).join(' ');
  const grown = fly.animate([{ clipPath: `inset(${clip})` }, { clipPath: 'inset(0px)' }], grow).finished.catch(() => {}).then(() => ghost.remove());
  if (pic) {
    const a = art.getBoundingClientRect();
    pic.animate([{ transform: 'none' }, { transform: `translate(${W * .6 - (a.left + a.width / 2)}px, ${bar + a.height * .65 - (a.top + a.height / 2)}px) scale(1.3)` }], grow);
  }
  const me = flight = {
    hash,
    end() { clearTimeout(me.guard); fly.remove(); ghost.remove(); document.body.classList.remove('we-flying', 'we-landing'); html.style.scrollbarGutter = ''; if (flight === me) flight = null; },
    async land(root) {
      await Promise.all([grown, Promise.race([root.querySelector('.wv-art')?.decode().catch(() => {}), wait(900)])]);
      if (flight !== me) return;
      const h1 = root.querySelector('.wx-top h1'), to = h1.getBoundingClientRect(), from = name.getBoundingClientRect();
      const k = parseFloat(getComputedStyle(h1).fontSize) / parseFloat(name.style.fontSize);
      document.body.classList.add('we-landing');
      // Prima esce la vecchia arma, poi entra quella in vetrina: insieme si confondono.
      setTimeout(() => { if (flight === me) document.body.classList.remove('we-flying'); }, 240);
      const out = { duration: 420, easing: 'ease-out', fill: 'both' };
      pic?.animate([{ opacity: 1 }, { opacity: 0 }], { ...out, duration: 260 });
      fly.animate([{ backgroundColor: '#0a0f17' }, { backgroundColor: 'transparent' }], out);
      fly.querySelector('i').animate([{ opacity: 1 }, { opacity: 0 }], out);
      await name.animate([{ transform: 'none' }, { transform: `translate(${to.left - from.left}px, ${to.top + to.height / 2 - from.top - from.height * k / 2}px) scale(${k})` }],
        { duration: 560, easing: EASE, fill: 'both' }).finished.catch(() => {});
      me.end();
    },
    guard: setTimeout(() => me.end(), 5000), // se la pagina non arriva, non resta coperta
  };
  fly.prepend(document.createElement('i'));
  location.hash = hash;
}
// Ritorno: il colore dell'elemento copre la pagina, poi tutto si richiude nel suo pannello e il titolo torna al suo posto.
function goBack(page) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !page.animate) return;
  const html = document.documentElement, W = html.clientWidth, H = window.innerHeight;
  const bar = Math.max(0, document.querySelector('.topbar').getBoundingClientRect().bottom);
  const h1 = page.querySelector('.wx-top h1'), at = page.getBoundingClientRect(), from = h1.getBoundingClientRect();
  const size = Math.min(72, Math.max(40, window.innerWidth * .05)), k = parseFloat(getComputedStyle(h1).fontSize) / size;
  const away = from.bottom < bar; // pagina scorsa in giù: il titolo non si vede, quindi compare al suo posto
  const x = from.left, y = from.top + (away ? window.scrollY : 0) + from.height / 2 - size * k / 2;

  const ghost = document.createElement('div');
  ghost.className = 'we-ghost'; ghost.setAttribute('aria-hidden', 'true'); ghost.inert = true;
  ghost.style.cssText = `top:${at.top}px;width:${at.width}px;height:${at.height}px`;
  const rails = [...page.querySelectorAll('.ws-rail')].map(n => [n, n.scrollLeft]);
  ghost.append(page); // la pagina vera, non una copia: il router sta comunque per sostituirla
  const fly = document.createElement('div');
  fly.className = `we-fly ${page.classList.contains('wx-arm') ? 'wx-arm' : ''}`; fly.setAttribute('aria-hidden', 'true');
  fly.style.cssText = `top:${bar}px;width:${W}px;height:${H - bar}px;--el:${page.style.getPropertyValue('--el')}`;
  const name = Object.assign(document.createElement('b'), { textContent: h1.textContent });
  name.style.cssText = `left:${x}px;top:${y - bar}px;font-size:${size}px;transform:scale(${k})`;
  fly.append(document.createElement('i'), name);
  document.body.append(ghost, fly);
  rails.forEach(([n, left]) => { n.scrollLeft = left; });
  document.body.classList.add('we-closing');
  html.style.scrollbarGutter = 'stable';
  const cover = { duration: 240, easing: 'ease-out', fill: 'both' };
  fly.animate([{ backgroundColor: 'transparent' }, { backgroundColor: '#0a0f17' }], cover);
  if (away) name.animate([{ opacity: 0 }, { opacity: 1 }], cover);
  const covered = fly.querySelector('i').animate([{ opacity: 0 }, { opacity: 1 }], cover).finished.catch(() => {});
  const me = flight = {
    hash: location.hash,
    end() { clearTimeout(me.guard); fly.remove(); ghost.remove(); document.body.classList.remove('we-closing'); html.style.scrollbarGutter = ''; if (flight === me) flight = null; },
    async land(root) {
      await covered;
      if (flight !== me) return;
      ghost.remove();
      const panel = root.querySelector('.we-p.on'), art = panel?.querySelector('.we-art'), title = panel?.querySelector('.we-title h2');
      if (!panel) return me.end();
      const box = panel.getBoundingClientRect(), to = title.getBoundingClientRect(), close = { duration: 640, easing: EASE, fill: 'both' };
      if (art) {
        const a = art.getBoundingClientRect(), pic = Object.assign(new Image(), { src: art.src, alt: '', className: 'we-fly-art' });
        pic.style.cssText = `left:${a.left}px;top:${a.top - bar}px;width:${a.width}px;height:${a.height}px`;
        name.before(pic);
        pic.animate([{ transform: `translate(${W * .6 - (a.left + a.width / 2)}px, ${bar + a.height * .65 - (a.top + a.height / 2)}px) scale(1.3)` }, { transform: 'none' }], close);
        pic.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, easing: 'ease-out', fill: 'both' });
      }
      name.animate([{ transform: `scale(${k})` }, { transform: `translate(${to.left - x}px, ${to.top + to.height / 2 - size / 2 - y}px)` }], close);
      const clip = [box.top - bar, W - box.right, H - box.bottom, box.left].map(v => `${Math.max(0, v)}px`).join(' ');
      await fly.animate([{ clipPath: 'inset(0px)' }, { clipPath: `inset(${clip})` }], close).finished.catch(() => {});
      document.body.classList.remove('we-closing');
      await fly.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: 'both' }).finished.catch(() => {});
      me.end();
    },
    guard: setTimeout(() => me.end(), 5000),
  };
}

// Questo ascolto parte prima del router di app.js: la pagina da cui si esce è ancora intera.
// Vale per il link "Armi" e per il tasto indietro del browser.
window.addEventListener('hashchange', (e) => {
  if (flight && location.hash !== flight.hash) flight.end();
  const page = document.querySelector('#app > .wx-el');
  const to = location.hash.replace(/\?mostra=\w+$/, ''); // con altri filtri si va all'elenco, senza animazione
  if (!flight && page && SEZIONI[to.slice(4)] && e.oldURL.split('#')[1]?.startsWith(`${to.slice(1)}/`)) goBack(page);
});

export const isGroup = (sec, slug) => !!SEZIONI[sec]?.groups.some(e => e.slug === slug);
export const hasPanels = (sec) => !!SEZIONI[sec];

// Risposte tenute per qualche minuto: aprendo un pannello si prepara già la sua pagina, così l'animazione non aspetta.
const kept = new Map();
function remember(api, path) {
  const hit = kept.get(path);
  if (hit && Date.now() - hit.at < 300e3) return hit.data;
  const data = api(path);
  kept.set(path, { at: Date.now(), data });
  data.catch(() => kept.delete(path));
  return data;
}

export async function viewWeaponIdeas(secId, idea, { $app, api: fetchApi, esc, img, fmt, defLink, ARROW, ELEMENT_COLORS, stale, own, mode = '' }) {
  const base = `#/s/${secId}`, tail = mode ? `?mostra=${mode}` : '', keep = keeper(own, mode);
  const api = (path) => remember(fetchApi, path);
  const kit = SEZIONI[secId], arm = secId === 'armature';
  const views = { ...(arm ? {} : { vetrina, scaffali }), elementi, ...Object.fromEntries(kit.groups.map(e => [e.slug, () => elemento(e)])) };
  if (!views[idea]) { $app.innerHTML = '<div class="empty">Pagina non trovata.</div>'; return; }
  const [exotics, everything] = await Promise.all([api(`section/${secId}?tier=6&limit=200`), api(`section/${secId}?limit=1`)]);
  if (stale()) return;
  const byId = new Map(exotics.rows.map(r => [r.id, r]));
  const shown = exotics.rows.filter(r => keep(r.id)); // le esotiche del modo scelto; byId le tiene tutte, per le immagini dei pannelli
  const damage = new Map(everything.facets.damageTypes.map(d => [String(d.v), d]));
  const nameOf = (e) => (e.variants > 1 && e.base_name) || e.name;
  const colorOf = (id) => (arm ? CLASSI.find(c => c.id === id)?.color : ELEMENT_COLORS[id]) || KINETIC;
  const elOf = (e) => colorOf(String(e[kit.field]));
  // I gruppi della sezione (elementi o classi) con nome, icona e numero di voci presi dai dati.
  const groups = kit.groups.map(e => {
    const v = arm ? everything.facets.classes.find(c => String(c.v) === e.id) : damage.get(e.id);
    const have = own?.by[arm ? 'cls' : 'dmg']?.[e.id];
    return v && { ...e, name: e.name || v.name, icon: v.icon, n: inMode(mode, have, v.n), have, color: colorOf(e.id) };
  }).filter(Boolean);
  const elIcon = (e, s = 18) => { const d = damage.get(String(e.damage_type_hash)); return d?.icon ? `<img src="${img(d.icon)}" alt="${esc(d.name)}" width="${s}" height="${s}">` : ''; };
  const link = (p) => esc(`#/s/${secId}?${new URLSearchParams({ tab: secId, ...p, ...(mode && { mostra: mode }) })}`);
  const count = (n) => ({ ok: n?.[0], no: n && n[1] - n[0] });
  const seg = (n, at) => own ? modeNav(mode, count(n), fmt, (m) => `${at}${m ? `?mostra=${m}` : ''}`, !arm) : '';
  const total = [own?.got ?? 0, own?.total ?? 0];

  const f = everything.facets;
  const chips = (label, list) => `<section><b>${label}</b><div>${list.map(([text, p]) => `<a href="${link(p)}">${esc(text)}</a>`).join('')}</div></section>`;
  const top = `<header class="wx-top"><h1>${kit.title}</h1>${seg(own?.by.tab?.[secId] || total, base)}
    <form><input type="search" name="q" placeholder="${kit.find}" aria-label="${kit.find}"></form>
    <details class="wx-filters"><summary>Filtri</summary><div class="wx-pop">
      ${chips(arm ? 'Classe' : 'Danno', groups.map(g => [g.name, { [kit.filter]: g.id }]))}
      ${chips('Rarità', f.tiers.map(t => [t.label, { tier: t.v }]))}
      ${chips('Tipo', f.typeNames.map(t => [t.v, { typeName: t.v }]))}</div></details>
    <a class="wx-all" href="${link({})}">${mode ? 'Vedi l’elenco' : kit.all(fmt(everything.total))}</a></header>`;

  await views[idea]();
  if (own) markOwned($app.querySelector(".wx"), own, !!mode);
  const search = $app.querySelector('.wx-top form');
  if (search) search.onsubmit = (e) => { e.preventDefault(); location.hash = `#/s/${secId}?${new URLSearchParams({ tab: secId, q: search.q.value.trim(), ...(mode && { mostra: mode }) })}`; };

  async function vetrina() {
    const guns = VETRINA.map(id => byId.get(id)).filter(Boolean);
    if (!guns.length) return void ($app.innerHTML = '<div class="empty">Nessuna arma da mostrare.</div>');
    $app.innerHTML = `<div class="wx wv">${top}${spotlight(guns)}</div>`;
    await wireSpotlight($app.querySelector('.wv'), guns);
  }

  function spotlight(guns) {
    return `<div class="wv-info" aria-live="polite"></div>
      <nav class="wv-rack" aria-label="${kit.others}">${guns.map(g => `<button type="button" data-id="${g.id}" style="--el:${elOf(g)}">
        <img src="${img(g.image)}" alt=""><b>${esc(nameOf(g))}</b><small>${esc(g.type_name)}</small></button>`).join('')}</nav>`;
  }

  async function wireSpotlight(root, guns) {
    const info = root.querySelector('.wv-info');
    let turn = 0;
    const show = async (g) => {
      const mine = ++turn;
      root.querySelectorAll('.wv-rack button').forEach(b => b.setAttribute('aria-pressed', b.dataset.id === g.id));
      const { def, item } = await api(`def/${ITEM_TBL}/${g.id}`);
      if (mine !== turn || !root.isConnected) return;
      root.style.setProperty('--el', elOf(g));
      root.querySelector('.wv-art')?.remove();
      root.insertAdjacentHTML('afterbegin', `<img class="wv-art" src="${img(g.image)}" alt="">`);
      // Il perk esotico: il primo delle armi, l'ultimo tra le caratteristiche delle armature.
      const perk = arm ? item.sockets?.find(c => c.categoryHash === '3154740035')?.sockets.at(-1)?.plugs?.[0] : item.sockets?.[0]?.sockets?.[0]?.plugs?.[0];
      info.innerHTML = `<p class="wv-kind">${elIcon(g, 22)}${esc(g.type_name)}</p>
        <h2>${esc(nameOf(g))}</h2>
        ${own && keeper(own, 'no')(g.id) ? whereBox(own.where(g.id), esc, true) : ''}
        ${def.flavorText ? `<p class="wv-flavor">${esc(def.flavorText)}</p>` : ''}
        ${perk ? `<div class="wv-perk">${perk.icon ? `<img src="${img(perk.icon)}" alt="">` : ''}<span><b>${esc(perk.name)}</b><span>${esc(perk.description)}</span></span></div>` : ''}
        <a class="wv-open" href="${defLink(g.tbl, g.id)}">${kit.one} ${ARROW}</a>`;
    };
    root.querySelector('.wv-rack').onclick = (e) => { const b = e.target.closest('button'); if (b) show(byId.get(b.dataset.id)); };
    await show(guns[0]);
  }

  function scaffali() {
    $app.innerHTML = `<div class="wx ws">${top}${SCAFFALI.map((s, i) => {
      const lead = s.first.map(id => byId.get(id)).filter(Boolean);
      const guns = [...lead, ...exotics.rows.filter(r => s.types.includes(r.type_name) && !lead.includes(r))].slice(0, 12);
      return shelf(s.title, `<p>${s.say}</p>`, guns, !i);
    }).join('')}</div>`;
    wireShelves();
  }

  function shelf(title, say, guns, lead) {
    return `<section class="ws-shelf ${lead ? 'lead' : ''}"><div class="ws-say"><h2>${title}</h2>${say}
          <div class="ws-nav"><button type="button" data-dir="-1" aria-label="Indietro">${ARROW}</button><button type="button" data-dir="1" aria-label="Avanti">${ARROW}</button></div></div>
        <div class="ws-rail">${guns.map(g => `<a class="ws-gun" href="${defLink(g.tbl, g.id)}" style="--el:${elOf(g)}">
          <img class="art" loading="lazy" src="${img(g.image)}" alt=""><span class="ws-tag"><b>${esc(nameOf(g))}</b><span>${elIcon(g, 16)}${esc(g.type_name)}</span></span></a>`).join('')}</div></section>`;
  }

  function wireShelves() {
    $app.querySelectorAll('.ws-nav button').forEach(b => { b.onclick = () => {
      const rail = b.closest('.ws-shelf').querySelector('.ws-rail');
      rail.scrollBy({ left: b.dataset.dir * rail.clientWidth * .7, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }; });
  }

  // Pagina di un elemento: un'arma in vetrina, poi gli scaffali con tutto il resto di quell'elemento.
  async function elemento(group) {
    const e = groups.find(g => g.id === group.id);
    if (!e) { $app.innerHTML = '<div class="empty">Pagina non trovata.</div>'; return; }
    kit.open = e.id;
    const picked = e.vetrina.map(id => byId.get(id)).filter(g => g && keep(g.id));
    const guns = !mode ? picked : [...picked, ...shown.filter(g => String(g[kit.field]) === e.id && !picked.includes(g))].slice(0, 6);
    const shelves = await (arm ? armorShelves(e, guns) : weaponShelves(e, guns));
    if (stale()) return;
    const head = `<header class="wx-top"><a class="wx-back" href="${base}${tail}">${ARROW}${kit.title}</a><h1>${esc(e.name)}</h1>
      <nav class="wx-els" aria-label="${kit.nav}">${groups.map(x => `<a href="${base}/${x.slug}${tail}" style="--el:${x.color}" title="${esc(x.name)}" ${x === e ? 'aria-current="page"' : ''}>${x.icon ? `<img src="${img(x.icon)}" alt="${esc(x.name)}" width="24" height="24">` : esc(x.name)}</a>`).join('')}</nav>
      ${seg(e.have, `${base}/${e.slug}`)}<a class="wx-all" href="${link({ [kit.filter]: e.id })}">${mode ? 'Vedi l’elenco' : kit.all(fmt(e.n))}</a></header>`;
    $app.innerHTML = `<div class="wx wx-el ${arm ? 'wx-arm' : ''}" style="--el:${e.color}">
      ${guns.length ? `<section class="wv">${head}${spotlight(guns)}</section>` : head}
      ${mode && !shelves.length && !guns.length ? `<div class="wl-empty"><h2>${mode === 'ok' ? 'Qui non hai ancora niente' : 'Qui non ti manca niente'}</h2><p><a href="${base}/${e.slug}">Vedi tutto</a></p></div>` : ''}
      <div class="ws">${shelves.map(s => shelf(s.title, `<p>${s.say}</p><p class="ws-types">${s.counts.map(([t, n]) => `<a href="${link({ [kit.filter]: e.id, typeName: t })}">${esc(t)} <small>${n}</small></a>`).join('')}</p>`, s.guns)).join('')}</div></div>`;
    wireShelves();
    if (guns.length) await wireSpotlight($app.querySelector('.wv'), guns);
    new Image().src = img(byId.get(e.art)?.image); // serve al ritorno
    if (!stale()) flight?.land($app.querySelector('.wx-el'));
  }

  async function weaponShelves(e, featured) {
    const rows = (await api(`section/armi?dmg=${e.id}&limit=500`)).rows.filter(r => keep(r.id));
    const rest = rows.filter(r => !featured.some(g => g.id === r.id));
    return SCAFFALI_ELEMENTO.map(s => ({ ...s, guns: spread(rest.filter(r => s.types.includes(r.type_name)), s.types).slice(0, 14),
      counts: s.types.map(t => [t, rows.filter(r => r.type_name === t).length]).filter(([, n]) => n) })).filter(s => s.guns.length);
  }

  // Le armature di una classe sono quasi mille: si chiede uno scaffale alla volta, con le esotiche davanti e poi le leggendarie.
  async function armorShelves(e, featured) {
    const shelves = await Promise.all(SCAFFALI_CLASSE.map(async (s) => {
      const type = s.types[Number(e.id)];
      const { rows, total } = await api(`section/armature?${new URLSearchParams({ cls: e.id, typeName: type, limit: 60, ...(mode && { mio: 1, mostra: mode }) })}`);
      const names = new Set(featured.map(g => g.name));
      const rest = rows.filter(r => !names.has(r.name) && names.add(r.name)); // set diversi hanno pezzi con lo stesso nome
      const exo = rest.filter(r => r.tier_type === 6).slice(0, 9);
      return { ...s, guns: [...exo, ...rest.filter(r => r.tier_type !== 6)].slice(0, 14), counts: [[type, total]] };
    }));
    return shelves.filter(s => s.guns.length);
  }

  // Prima le esotiche, poi un'arma per tipo a turno: così uno scaffale non parte con dieci fucili uguali.
  function spread(list, types) {
    const exo = list.filter(g => g.tier_type === 6), piles = types.map(t => list.filter(g => g.tier_type !== 6 && g.type_name === t));
    const out = [];
    for (let i = 0; piles.some(p => p[i]); i++) for (const p of piles) if (p[i]) out.push(p[i]);
    return [...exo, ...out];
  }

  function elementi() {
    $app.innerHTML = `<div class="wx we ${arm ? 'wx-arm' : ''}">${top}<div class="we-row">${groups.map(e => {
      const art = byId.get(e.art), icon = e.icon ? `<img src="${img(e.icon)}" alt="">` : '';
      const mine = shown.filter(r => String(r[kit.field]) === e.id), lead = art && keep(art.id) ? [art] : [];
      const guns = [...lead, ...mine.filter(r => r !== art)].slice(0, 6);
      const on = e.id === kit.open; // tornando indietro si ritrova aperto l'elemento da cui si arriva
      return `<section class="we-p ${on ? 'on' : ''}" data-to="${base}/${e.slug}${tail}" data-lead="${esc(img(byId.get(e.vetrina[0])?.image))}" style="--el:${e.color};--dx:${e.dx}">
        ${art ? `<img class="we-art" src="${img(art.image)}" alt="">` : ''}
        <button class="we-tab" type="button" aria-expanded="${on}"><b>${esc(e.name)}</b>${icon}</button>
        <div class="we-in"><div class="we-title">${icon}<h2><a href="${base}/${e.slug}${tail}">${esc(e.name)}</a></h2></div>
          <p class="we-say">${e.say}${e.have ? ` <b>Ne hai ${fmt(e.have[0])} su ${fmt(e.have[1])}.</b>` : ''}</p>
          <div class="we-rack">${guns.map(g => `<a href="${defLink(g.tbl, g.id)}"><img data-src="${esc(img(g.image))}" alt=""><span><b>${esc(nameOf(g))}</b><small>${esc(g.type_name)}</small></span></a>`).join('')}</div>
          <a class="we-more" href="${base}/${e.slug}${tail}">${kit.explore(fmt(e.n))}${{ ok: arm ? ' sbloccati' : ' sbloccate', no: ' mancanti' }[mode] || ''} ${ARROW}</a></div></section>`;
    }).join('')}</div></div>`;
    const panels = [...$app.querySelectorAll('.we-p')];
    const warm = (p) => {
      const g = groups.find(x => x.slug === p?.dataset.to.split('?')[0].split('/').pop());
      if (!g) return;
      // Le immagini grandi dell'elenco si caricano solo per i pannelli che si aprono.
      p.querySelectorAll('img[data-src]').forEach(i => { i.onload = () => i.classList.add('in'); i.src = i.dataset.src; i.removeAttribute('data-src'); });
      if (p.dataset.lead) new Image().src = p.dataset.lead;
      (arm ? armorShelves(g, []) : weaponShelves(g, [])).catch(() => {});
      api(`def/${ITEM_TBL}/${g.vetrina[0]}`).catch(() => {});
    };
    warm(panels.find(p => p.classList.contains('on')));
    const open = (p) => { warm(p); panels.forEach(x => { x.classList.toggle('on', x === p); x.querySelector('.we-tab').setAttribute('aria-expanded', x === p); }); };
    let timer;
    // Il pannello aperto porta alla pagina dell'elemento: dal nome, dal pulsante o dall'immagine.
    $app.querySelector('.we-row').onclick = (e) => {
      const p = e.target.closest('.we-p'), a = e.target.closest('a');
      if (!p?.classList.contains('on') || e.target.closest('.we-tab') || (a && a.getAttribute('href') !== p.dataset.to)) return;
      if (e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      e.preventDefault(); clearTimeout(timer); takeOff(p, p.dataset.to);
    };
    panels.forEach(p => {
      p.querySelector('.we-tab').onclick = () => { open(p); p.querySelector('.we-title a')?.focus({ preventScroll: true }); };
      // Un attimo di attesa: attraversando i pannelli col mouse non si aprono tutti.
      p.onpointerenter = (e) => { clearTimeout(timer); if (e.pointerType === 'mouse') timer = setTimeout(() => open(p), 160); };
      p.onpointerleave = () => clearTimeout(timer);
    });
    flight?.land($app.querySelector('.we'));
  }
}
