// Il Direttore: la pagina iniziale delle mappe, uguale alla schermata Destinazioni del gioco.
// La scena è in direttore-scena.js; qui ci sono nomi, collegamenti, riquadro e movimento. Senza immagini si usa quello disegnato.
import { createScene, DEEP, W, H } from './direttore-scena.js';
import { drawnDirector } from './direttore-disegnato.js';

// x y r: dove si preme. l: righe del nome con il centro della prima (o il bordo destro, con right). Testi: quelli del gioco.
const NODES = [
  { id: 'europa', x: 239, y: 262, r: 90, l: [240, 262, 'Europa'], name: 'Rathmore Chaos, Europa', text: 'Una luna gelida e desolata, testimonianza dell’ambizione e dell’arroganza umane.' },
  { id: 'nessus', x: 687, y: 198, r: 64, l: [690, 202, 'Nessus'], name: 'Valle Arcadica, Nessus', text: 'Un planetoide dall’orbita irregolare, convertito dai vex per scopi sconosciuti.' },
  { id: 'citta-sognante', x: 1385, y: 205, r: 78, l: [1350, 198, 'Città', 'Sognante'], right: true, name: 'La Città Sognante', text: 'Una roccaforte sacra per gli insonni, nascosta sull’Atollo da tempo immemore.' },
  { id: 'kepler', x: 1666, y: 265, r: 84, l: [1668, 266, 'Kepler'], name: 'Kepler, Nube di Oort', text: 'Un faro, come un richiamo dal mare delle stelle. Un’enclave perduta, priva di ormeggi nel tempo.' },
  { id: 'neomuna', x: 511, y: 444, r: 117, l: [513, 445, 'Nettuno'], name: 'Neomuna, Nettuno', text: 'Una metropoli tecnologica nascosta, non afflitta dal Crollo.' },
  { id: 'pallido-cuore', x: 960, y: 406, r: 98, l: [962, 494, 'Pallido Cuore'], name: 'Pallido Cuore, Viaggiatore', text: 'Un surreale dominio di ricordi dentro il Viaggiatore, corrotto dal Testimone.' },
  { id: 'eterno', x: 1276, y: 420, r: 74, l: [1278, 466, 'Eternità'], name: 'Eternità', text: 'Una strana dimensione parallela, dove molteplici realtà da tutto il paraverso convergono e si sovrappongono.' },
  { id: 'tronomondo', x: 1573, y: 455, r: 64, l: [1574, 496, 'Tronomondo', 'di Savathûn'], name: 'Corte di Savathûn, tronomondo', text: 'I meccanismi interni della mente di Savathûn, portati in vita in un misterioso tronomondo di sua creazione.' },
  { id: 'frontiera', x: 1574, y: 684, r: 116, l: [1574, 655, 'Frontiera', 'senza legge'], name: 'Frontiera senza legge', text: 'Un luogo ostile dove le cerchie rivali ambiscono a potere e alleanze, mutevoli come le sabbie.' },
  { id: 'luna', x: 323, y: 840, r: 118, l: [323, 805, 'Luna'], name: 'La Luna', text: 'Un’antica malvagità si sta risvegliando sotto la martoriata superficie della Luna.' },
  { id: 'zme', x: 670, y: 731, r: 62, l: [671, 808, 'Z.M.E.'], name: 'Zona Morta Europea, Terra', text: 'La culla dell’umanità, un mondo di antica gloria in attesa di essere riconquistato.' },
  { id: 'torre', x: 960, y: 687, r: 76, l: [962, 774, 'Torre'], name: 'La Torre', text: 'Gli ultimi superstiti dell’umanità sulla Terra vivono nell’Ultima Città, sotto lo sguardo vigile dei guardiani della Torre.' },
  { id: 'cosmodromo', x: 1249, y: 731, r: 62, l: [1251, 808, 'Cosmodromo'], name: 'Cosmodromo', text: 'Un complesso spaziale in rovina nell’Antica Russia.' },
];
const OPS = [
  { x: 711, c: '#5a7fd6', bg: '38, 58, 112', t: '81335131', to: 'assalti', name: 'Operazioni dell’Avanguardia', text: 'Affronta avvincenti missioni cooperative in cui il lavoro di squadra è tutto. Combatti al fianco di altri guardiani per sconfiggere potenti nemici e completare vari obiettivi.' },
  { x: 835, c: '#c04a48', bg: '104, 34, 38', t: '81335133', to: 'crogiolo', name: 'Il Crogiolo', text: 'Affina le tue abilità e conquista la gloria in battaglia contro altri guardiani.' },
  { x: 960, c: '#3f9c7d', bg: '30, 84, 70', t: '81335136', to: 'azzardo', name: 'Azzardo', text: 'Intraprendi attività illecite contro i nemici dell’umanità e altri guardiani.' },
  { x: 1084, c: '#cfd2d6', bg: '18, 20, 28', t: '8133512F', to: 'incursioni', name: 'Leggende', text: 'Contenuti storici tra cui leggende e segrete.' },
  { x: 1209, c: '#27c2b8', bg: '14, 104, 104', t: '8133513F', to: '', diamond: true, name: 'Attività', text: 'Tutte le attività, con quelle in evidenza questa settimana.' },
];
// La distorsione passa a un'altra destinazione ogni ora, sempre in quest'ordine. Il gioco non lo comunica: ordine e ora di partenza
// vengono dalla community (wewantdestiny3.com e kyberscorner.com, concordi il 23/12/2026) e una registrazione del gioco di quel giorno li conferma per la ZME, con il cambio allo scoccare dell'ora. Se il gioco cambia giro, si corregge qui.
const RIFTS = ['cosmodromo', 'zme', 'citta-sognante', 'tronomondo', 'luna', 'europa', 'nessus'], RIFT_HOUR = Date.UTC(2026, 11, 22, 23) / 36e5;
export const distorted = (now = Date.now()) => RIFTS[(((Math.floor(now / 36e5) - RIFT_HOUR) % 7) + 7) % 7];
const STAR = 'M0-16Q1-8 5-6 8-3 11 0 8 3 5 6 1 8 0 16-1 8-5 6-8 3-11 0-8-3-5-6-1-8 0-16Z';
const RIFT = '<svg class="dg-rift" viewBox="-11 -16 22 32" aria-hidden="true"><path fill-rule="evenodd" d="M0-16Q1-8 5-6 8-3 11 0 8 3 5 6 1 8 0 16-1 8-5 6-8 3-11 0-8-3-5-6-1-8 0-16ZM-1.500-4Q-6-4-6 0T-1.500 4Q-3 0-1.500-4ZM1.500-4Q6-4 6 0T1.500 4Q3 0 1.500-4Z"/><path class="wave" d="' + STAR + '"/></svg>';
const pc = (v, of) => `${(v / of * 100).toFixed(3)}%`;
const HEX = 'M0-54 46-27V27L0 54-46 27V-27Z', DIA = 'M0-54 54 0 0 54-54 0Z';
const GLOBE = '<svg viewBox="-16 -16 32 32" aria-hidden="true"><circle r="12"/><path d="M-12 0H12M0-15V15M-10-6H10M-10 6H10"/><ellipse rx="5.500" ry="12"/></svg>';

const CLOCK = '<svg viewBox="-9 -9 18 18" aria-hidden="true"><circle r="7.500"/><path d="M0-4.500V0H4"/></svg>';
const left = () => { const s = Math.ceil((36e5 - Date.now() % 36e5) / 1000), t = (v) => String(v).padStart(2, '0'); return `${Math.floor(s / 3600)}:${t(Math.floor(s / 60) % 60)}:${t(s % 60)}`; };

export async function director(ctx) {
  const { $app, api, esc, found } = ctx, canvas = document.createElement('canvas');
  const [maps, done, scene] = await Promise.all([api('maps'), found(), createScene(canvas)]);
  if (!scene) return drawnDirector(ctx);
  const byId = Object.fromEntries(maps.map(m => [m.id, m]));
  const info = (m) => {
    if (!m) return 'La mappa di questa destinazione non c’è ancora.';
    const got = done ? m.finds.filter(k => done[k]).length : 0;
    return done && m.finds.length ? `Trovati: ${got} di ${m.finds.length}` : m.placed ? `Punti sulla mappa: ${m.placed}` : 'Punti ancora da mettere sulla mappa.';
  };
  const label = (n) => { const [x, y, ...rows] = n.l; return `<span class="dg-l${n.right ? ' right' : ''}" style="left:${pc(x, W)};top:${pc(y, H)}" aria-hidden="true">${RIFTS.includes(n.id) ? RIFT : ''}${rows.map(r => `<span>${esc(r)}</span>`).join('')}</span>`; };
  $app.innerHTML = `<div class="dg"><div class="dg-view"><div class="dg-stage"><h1 class="dg-h">Direttore</h1>
    <svg class="dg-frame" viewBox="0 0 ${W} ${H}" aria-hidden="true"><path d="M30 30H1890V1049H30Z"/><path d="M14 14H1906V1065H14Z" opacity=".5"/>
      <path class="on" d="M648 945H1270"/><path class="dots" d="M1897 172V440M1897 498V745M1897 760V1012"/><path class="side" d="M90 498 129 537 90 576 51 537ZM80 522H100M80 552H100M81 522 99 552M99 522 81 552M66 537H78M102 537H114"/></svg>
    <ul class="dg-list">${NODES.map((n, i) => { const m = byId[n.id], tag = m ? 'a' : 'span'; return `<li data-id="${n.id}" data-deep="${DEEP(n.id)}"><${tag} class="dg-n" ${m ? `href="#/mappe/${n.id}"` : 'tabindex="0"'} data-i="${i}" aria-label="${esc(`${n.name}. ${info(m)}`)}" style="left:${pc(n.x, W)};top:${pc(n.y, H)};width:${pc(n.r * 2, W)}"></${tag}>${label(n)}</li>`; }).join('')}</ul>
    <ul class="dg-ops" data-deep="1">${OPS.map((o, i) => `<li><a class="dg-o" data-o="${i}" href="#/s/attivita${o.to ? `?modo=${o.to}` : ''}" aria-label="${esc(o.name)}" style="left:${pc(o.x, W)};--c:${o.c};--bg:${o.bg}"><svg viewBox="-62 -62 124 124" aria-hidden="true"><path class="out" d="${o.diamond ? DIA : HEX}"/><path class="in" d="${o.diamond ? DIA : HEX}" transform="scale(.87)"/><path class="tip" d="M-24-47-17-53M24-47 17-53M-24 47-17 53M24 47 17 53"/><image href="/direttore/${o.t}.png" x="-56" y="-47" width="112" height="94"/></svg></a></li>`).join('')}</ul>
  </div></div><div class="dg-tip" hidden></div></div>`;
  const root = $app.querySelector('.dg'), view = root.querySelector('.dg-view'), stage = root.querySelector('.dg-stage'), tip = root.querySelector('.dg-tip');
  canvas.className = 'dg-sky'; canvas.setAttribute('aria-hidden', 'true'); view.prepend(canvas);
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const layers = [...stage.querySelectorAll('[data-deep]')], state = { pan: [0, 0], zoom: null, distort: null }, aim = [0, 0], start = performance.now();
  let last = start, queued = false;
  const paint = () => scene.draw(still ? 0 : (performance.now() - start) / 1000 + 20, state);
  const fit = () => { if (view.clientWidth && view.clientHeight) { scene.size(view.clientWidth, view.clientHeight, Math.min(devicePixelRatio || 1, 2)); paint(); } };
  const ro = new ResizeObserver(() => root.isConnected ? fit() : ro.disconnect());
  ro.observe(view); fit();
  if (root.scrollWidth > root.clientWidth) root.scrollLeft = (root.scrollWidth - root.clientWidth) / 2; // sul telefono si parte dal centro

  const setRift = () => {
    if (!root.isConnected) return;
    state.distort = distorted();
    for (const li of root.querySelectorAll('.dg-list li')) {
      const el = li.querySelector('.dg-n'), n = NODES[el.dataset.i], on = n.id === state.distort;
      li.classList.toggle('rift', on); el.setAttribute('aria-label', `${n.name}. ${on ? 'Distorsione in corso. ' : ''}${info(byId[n.id])}`);
    }
    ask(); setTimeout(setRift, 36e5 - Date.now() % 36e5 + 500);
  };
  const frame = (now) => {
    if (!root.isConnected) return scene.free();
    const dt = Math.min(.1, (now - last) / 1000); last = now; queued = false;
    if (!still) { const e = 1 - Math.exp(-dt * 25); for (const i of [0, 1]) state.pan[i] += (aim[i] - state.pan[i]) * e; const s = stage.clientWidth / W; for (const el of layers) el.style.transform = `translate(${(state.pan[0] * el.dataset.deep * s).toFixed(2)}px, ${(state.pan[1] * el.dataset.deep * s).toFixed(2)}px)`; }
    if (state.zoom) state.zoom.k = Math.min(1, state.zoom.k + dt / .42);
    paint();
    if (!still) requestAnimationFrame(frame);
  };
  const ask = () => { if (still && !queued) { queued = true; requestAnimationFrame(frame); } };
  requestAnimationFrame(frame); setRift();

  // Il riquadro del gioco segue il puntatore: verso il centro dello schermo, sotto se si è in alto e sopra se si è in basso.
  const place = (x, y) => {
    const b = root.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight, X = x - b.left, Y = y - b.top, s = stage.clientWidth / W;
    const L = X > b.width * .57 ? X - w - 20 * s : X + 48 * s, T = Y > b.height * .43 ? Y - h - 17 * s : Y + 62 * s;
    tip.style.left = `${Math.max(8, Math.min(b.width - w - 8, L))}px`; tip.style.top = `${Math.max(8, Math.min(b.height - h - 8, T))}px`;
  };
  const show = (el, x, y) => {
    const n = NODES[el.dataset.i], o = OPS[el.dataset.o], d = n || o, m = n && byId[n.id];
    tip.innerHTML = `<header>${o ? `<img src="/direttore/${o.t}.png" alt="">` : GLOBE}<div><b>${esc(d.name)}</b><span>${o ? 'Attività' : 'Destinazione'}</span></div></header><p>${esc(d.text)}</p>${n && n.id === state.distort ? `<div class="rift"><p>${RIFT}Le distorsioni contaminano l’area.</p><p>${CLOCK}Distorsioni per i prossimi: <b>${left()}</b></p></div>` : ''}${n ? `<p class="more">${esc(info(m))}</p>` : ''}${o || m ? '<footer>Seleziona</footer>' : ''}`;
    tip.hidden = false; place(x, y);
  };
  const hide = () => { tip.hidden = true; };
  const tick = setInterval(() => { if (!root.isConnected) return clearInterval(tick); const b = tip.querySelector('.rift b'); if (b && !tip.hidden) b.textContent = left(); }, 1000);
  const target = (e) => e.target.closest?.('.dg-n, .dg-o');
  root.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    const b = view.getBoundingClientRect(); aim[0] = (.5 - (e.clientX - b.left) / b.width) * 22.6; aim[1] = (.5 - (e.clientY - b.top) / b.height) * 12.8;
    const el = target(e); if (!el) { if (!tip.hidden) hide(); return; }
    if (tip.hidden || tip.dataset.k !== (el.dataset.i ?? `o${el.dataset.o}`)) { tip.dataset.k = el.dataset.i ?? `o${el.dataset.o}`; show(el, e.clientX, e.clientY); } else place(e.clientX, e.clientY);
  });
  root.addEventListener('pointerleave', () => { aim[0] = aim[1] = 0; hide(); });
  root.addEventListener('focusin', (e) => { const el = target(e); if (el?.matches(':focus-visible')) { const b = el.getBoundingClientRect(); show(el, b.right - 20, b.top); } });
  root.addEventListener('focusout', hide);

  // Il pianeta scelto viene incontro prima che si apra la mappa.
  root.addEventListener('click', (e) => {
    const a = e.target.closest('a.dg-n');
    if (!a || still || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    if (state.zoom) return;
    const n = NODES[a.dataset.i];
    state.zoom = { x: n.x, y: n.y, k: 0 }; root.classList.add('leaving'); tip.hidden = true;
    setTimeout(() => { if (root.isConnected) location.hash = a.getAttribute('href'); }, 420);
  });
}
