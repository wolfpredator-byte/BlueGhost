// La home (#/): contatori, incursioni e pianeti in una scena sola.
// La luce dell'hero scende sui contatori, l'incursione scelta riempie lo schermo e, scorrendo, si chiude nel pianeta Attività mentre si apre la carta.
import { PLACES, act, acts, chars, demoNote, goods, login, quests, raidPicker, starMap, steps, wireMap, wireRaids } from './home-ideas.js';

const clock = (iso, tag = 'b') => `<${tag} class="hf-clock" data-clock="${iso}"></${tag}>`;

// Armi in vendita oggi dai venditori, con i perk del pezzo e il prezzo.
const shops = ({ me, esc, img, rollLink, priceOf }) => {
  if (!me.vendors.length && !me.vendorsError) return '';
  return `<div class="hf-shops"><h2 class="big">Armi in vendita oggi</h2>${me.vendorsError ? `<p>Venditori non disponibili: ${esc(me.vendorsError)}</p>` : ''}
    ${me.vendors.map(v => `<h3>${esc(v.name)}</h3><div>${v.items.map(it => `<a href="${rollLink(it)}"><img src="${img(it.icon)}" alt="" loading="lazy"><span><b>${esc(it.name)}</b><small>${esc(it.type || '')}${it.perks.length ? `<br>${it.perks.map(p => esc(p.name)).join(', ')}` : ''}${it.costs.length ? `<br>${priceOf(it)}` : ''}</small></span></a>`).join('')}</div>`).join('')}</div>`;
};

export function fusione(d) {
  const { esc, img, t, whenIt, fmt, me, ARROW } = d, all = [...d.main, ...d.rest], q = quests(d);
  const first = me?.expiring[0], others = q.filter(p => p.hash !== first?.hash);
  const link = (p) => d.defLink(d.ITEM_TBL, p.hash);
  const next = first ? `<a class="hf-next" href="${link(first)}"><span>${esc(first.name)} scade tra</span>${clock(first.expires, 'strong')}<span>Sei a ${steps(first, fmt)}</span></a>`
    : t.resets ? `<div class="hf-next"><span>Il reset giornaliero è tra</span>${clock(t.resets.daily, 'strong')}<span>${whenIt(t.resets.daily)}</span></div>` : '';
  const cells = [
    ...others.slice(0, 2).map(p => `<a href="${link(p)}"><img src="${img(p.icon)}" alt=""><span><b>${p.ready ? 'Riscuoti' : `${Math.round(p.ratio * 100)}%`}</b><span>${esc(p.name)}</span></span>${p.ready ? ARROW : ''}</a>`),
    ...(t.resets && first ? [`<div><span>${clock(t.resets.daily)}<span>al reset giornaliero</span></span></div>`] : []),
    ...(t.resets ? [`<div><span>${clock(t.resets.weekly)}<span>al reset settimanale</span></span></div>`] : []),
  ];
  return `<section class="hf-now" aria-label="Cosa scade">${next}
      <div class="hi-pad"><div class="hf-cells">${cells.join('')}</div>${login(d)}
      <div class="hf-who"><p>${demoNote(d)}</p>${chars(d)}</div></div></section>
    <div class="hf-pin"><div class="hf-view">
      ${starMap(d)}
      ${all.length ? `<div class="hf-art" aria-hidden="true">${all.map(r => `<img src="${img(r.image)}" alt="">`).join('')}</div>
      <section class="hf-raid hi-pad" aria-label="Incursioni della settimana">${raidPicker(d, `Da completare prima di ${whenIt(t.resets.weekly)}.`)}</section>` : ''}
    </div></div>
    ${me ? `<section class="hf-day hi-pad">${others.length > 2 ? `<h2 class="big">Le altre imprese</h2><div class="hd-todo">${others.slice(2).map(p => `<a href="${link(p)}"><img src="${img(p.icon)}" alt=""><span><b>${esc(p.name)}</b><small>${p.say}</small></span><small>${steps(p, fmt)}</small></a>`).join('')}</div>` : ''}
      ${me.activities.length ? `<h2 class="big">Ricompense in evidenza</h2>${acts(d)}` : ''}${shops(d)}</section>` : ''}
    ${t.xur ? `<section class="hi-xur hf-xur hi-pad"><div><h2 class="big">Xûr</h2><p>${t.xur.here ? 'Lascia la Torre tra' : 'Torna tra'}</p>${clock(t.xur.change)}</div><div class="hi-goods">${t.xur.here ? goods(d) : ''}</div></section>` : ''}`;
}

const clamp = (v) => Math.max(0, Math.min(1, v));
const ease = (v) => v * v * (3 - 2 * v);
const two = (n) => String(Math.floor(n)).padStart(2, '0');
let chosen = 0; // l'incursione scelta resta quella anche cambiando personaggio

export function wireFusion(root, d) {
  const $ = (s) => root.querySelector(s);
  const hero = $('.h-hero'), pin = $('.hf-pin'), view = $('.hf-view'), art = $('.hf-art'), raid = $('.hf-raid'), stage = $('.hd-stage');
  const planets = [...root.querySelectorAll('.hd-p')], home = planets[PLACES.findIndex(p => p.id === 'attivita')], disc = home.querySelector('.hd-disc');
  const all = [...d.main, ...d.rest], calm = matchMedia('(prefers-reduced-motion: reduce)');
  wireMap(root);

  // Contatori dal vivo.
  const tick = () => {
    if (!root.isConnected) return stop();
    root.querySelectorAll('[data-clock]').forEach(c => {
      const s = Math.max(0, Math.floor((new Date(c.dataset.clock) - Date.now()) / 1000)), g = Math.floor(s / 86400);
      c.textContent = `${g ? `${g}g ` : ''}${two(s / 3600 % 24)}:${two(s / 60 % 60)}:${two(s % 60)}`;
    });
  };
  const timer = setInterval(tick, 1000);

  // Il pianeta Attività prende il paesaggio dell'incursione scelta: è lì che la scena va a finire.
  if (all.length) {
    const pics = art.querySelectorAll('img');
    wireRaids(root, d, (i) => { chosen = i; pics.forEach((m, k) => m.classList.toggle('on', k === i)); disc.querySelector('img').src = pics[i].src; }, Math.min(chosen, all.length - 1));
  }

  // Quanto è lontano ogni pianeta da Attività: i più vicini compaiono per primi.
  const o = PLACES.find(p => p.id === 'attivita');
  const far = PLACES.map(p => Math.hypot((p.x - o.x) * 15, p.y - o.y)), max = Math.max(...far);
  let pinned = false, raf = 0;
  const layout = () => {
    const W = document.documentElement.clientWidth, H = window.innerHeight;
    // Finestre molto alte, strette o con animazioni ridotte: le scene restano una sotto l'altra.
    pinned = !!raid && !calm.matches && W > 1000 && H >= 640 && H <= 1300;
    root.classList.toggle('pinned', pinned);
    root.style.setProperty('--hh', `${hero.getBoundingClientRect().height}px`);
    const ky = pinned ? H / 1080 : 1;
    stage.style.setProperty('--ky', ky);
    stage.style.setProperty('--k', W > 1000 ? Math.min(ky, W / 1440, 1.1) : 1);
    if (raid) view.style.setProperty('--rh', `${raid.offsetHeight}px`);
    frame();
  };
  const frame = () => {
    raf = 0;
    if (!pinned) {
      if (art) { art.removeAttribute('style'); raid.removeAttribute('style'); }
      stage.style.pointerEvents = ''; stage.style.setProperty('--in', 1);
      planets.forEach(p => { p.style.setProperty('--e', 1); }); home.style.opacity = '';
      return;
    }
    const r = pin.getBoundingClientRect(), W = view.clientWidth, H = view.clientHeight, at = clamp(-r.top / (r.height - H));
    const out = clamp((at - .06) / .2), a = ease(clamp((at - .1) / .6)), grow = clamp((at - .13) / .56), open = at > .74;
    raid.style.opacity = 1 - out;
    raid.style.transform = `translateY(${-70 * out}px)`;
    raid.style.pointerEvents = out > .4 ? 'none' : '';
    const v = view.getBoundingClientRect(), b = disc.getBoundingClientRect(), mix = (x, y, k = a) => x + (y - x) * k;
    // La larghezza si chiude un po' prima dell'altezza, così il riquadro diventa presto un cerchio.
    const wide = 1 - (1 - a) ** 1.5, w = mix(W, b.width, wide), h = mix(H, b.height), cx = mix(W / 2, b.left - v.left + b.width / 2);
    Object.assign(art.style, { left: `${cx - w / 2}px`, top: `${mix(0, b.top - v.top)}px`, width: `${w}px`, height: `${h}px`,
      borderRadius: `${Math.min(w, h) / 2 * Math.min(1, a * 1.8)}px`, opacity: 1 - clamp((at - .71) / .05), visibility: at > .77 ? 'hidden' : '' });
    art.style.setProperty('--a', a);
    art.style.setProperty('--f', clamp(r.top / H * 1.6)); // sfuma in alto solo mentre sale dai contatori
    stage.style.pointerEvents = open ? '' : 'none';
    stage.style.setProperty('--in', clamp((at - .56) / .2));
    home.style.opacity = at > .66 ? '' : 0;
    planets.forEach((p, i) => { if (p !== home) p.style.setProperty('--e', ease(clamp(grow * 1.6 - far[i] / max * .6)).toFixed(3)); });
  };
  const ask = () => { if (!root.isConnected) return stop(); raf ||= requestAnimationFrame(frame); };
  const stop = () => { clearInterval(timer); removeEventListener('scroll', ask); removeEventListener('resize', layout); };
  addEventListener('scroll', ask, { passive: true });
  addEventListener('resize', layout);

  // Con la tastiera la scena segue il fuoco: sui pianeti si apre la carta, sulle incursioni si torna indietro.
  const go = (end) => { if (pinned) scrollTo({ top: scrollY + pin.getBoundingClientRect().top + (end ? pin.offsetHeight - view.offsetHeight : 0) }); };
  stage.addEventListener('focusin', (e) => { if (e.target.matches(':focus-visible')) go(true); });
  raid?.addEventListener('focusin', (e) => { if (e.target.matches(':focus-visible')) go(false); });
  // Lo sfondo delle stelle e le misure valgono appena la pagina è a posto.
  tick(); layout();
  document.fonts?.ready.then(() => { if (root.isConnected) layout(); });
}
