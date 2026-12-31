import { fromOld } from './build-verdict.js';
import { NEEDS } from './build-rules.js';
// Tre pagine del Builder ispirate alle schermate del gioco (#/b-idee/<look>). Dati, cassetto e comandi sono quelli di builder-idee.js:
// qui c'è solo la composizione e le schede che si aprono al passaggio, come i riquadri del gioco.
//  (Personaggio e Modifiche hanno di serie l'arte della sottoclasse a tutto schermo con le braci; le varianti -arte restano come indirizzi.)
//  personaggio: il Guardiano al centro, armi e sottoclasse a sinistra, armature a destra, statistiche in colonna.
//  sottoclasse: l'arte della sottoclasse a tutto schermo nel colore dell'elemento, abilità, nature (aspetti) e frammenti in griglia.
//  modifiche:   l'albero delle armature con le mod, e il manufatto con la sua griglia di caratteristiche.
// personaggio-braci: la stessa schermata del personaggio su fondo scuro, con particelle nel colore dell'elemento (variante da confrontare).
// personaggio-arte: la stessa schermata con l'arte della sottoclasse a tutto schermo, nitida, al posto della nebbia (variante da confrontare).
// modifiche-arte: la pagina delle mod con la stessa arte e le braci, più scura a sinistra per leggere l'albero.
export const GAME_LOOKS = ['personaggio', 'sottoclasse', 'modifiche', 'personaggio-braci', 'personaggio-arte', 'modifiche-arte'];
const NAMES = { personaggio: 'Personaggio', sottoclasse: 'Sottoclasse', modifiche: 'Modifiche', 'personaggio-braci': 'Personaggio', 'personaggio-arte': 'Personaggio', 'modifiche-arte': 'Modifiche' };

const WEAPON = { kinetic: 'Cinetica', energy: 'Energetica', power: 'Pesante' };
const ARMOR = { helmet: 'Elmo', arms: 'Guanti', chest: 'Corazza', legs: 'Gambali', classItem: 'Oggetto di classe' };
const GLYPH = { helmet: '◓', arms: '✋', chest: '◈', legs: '▮', classItem: '≋' };
// Campioni (stops dal server): 1 barriera, 2 sovraccarichi, 3 inarrestabili; e la capacità che li ferma, col nome del gioco.
const CHAMP = { 1: ['Perforazione', 'campioni barriera'], 2: ['Disturbo', 'campioni sovraccarichi'], 3: ['Stordimento', 'campioni inarrestabili'] };
// Personaggio è il Builder vero e proprio (#/b); le altre schermate e le varianti restano sul loro indirizzo.
const route = (look) => look === 'personaggio' ? '#/b' : `#/b-idee/${look}`;
const goto = (s, look) => `${route(look)}${s.link ? `?${s.link}` : ''}`;
const ELEMENT = { solare: '#ff8a2a', arco: '#79d3ff', vuoto: '#b689ff', stasi: '#5c8cff', telascura: '#3fd6a2', prismatico: '#ff7ccf', cinetica: '#e6e6e6' };

export const parts = (s) => {
  const m = s.more || {};
  const picks = (m.picks || []).map((p, i) => ({ ...p, i }));
  const is = (re) => (p) => re.test(p.type);
  const aspects = picks.filter(is(/natura|aspett/i)), frags = picks.filter(is(/frammento/i));
  const abilities = picks.filter(p => !aspects.includes(p) && !frags.includes(p));
  // In gioco: super prima, poi classe, salto, corpo a corpo, granata.
  const rank = (p) => [/super/i, /classe/i, /salto|movimento/i, /corpo a corpo/i, /granata/i].findIndex(re => re.test(p.type));
  abilities.sort((a, b) => (rank(a) + 99) % 99 - (rank(b) + 99) % 99);
  const weapon = (slot) => s.w?.slot === slot ? { ...s.w, ...m.w, ex: true, open: 'arma', tip: 'w' }
    : (() => { const g = s.guns.find(x => x.slot === slot); return g ? { ...g, ...(m.guns || []).find(x => x.slot === slot), open: 'arma', tip: `gun:${slot}` } : { open: 'arma', tip: '', empty: true }; })();
  const armor = (slot) => {
    const piece = s.pieces.find(p => p.slot === slot), ex = s.x?.slot === slot;
    return { name: piece?.name || (ex ? s.x.name : ''), icon: piece?.icon || (ex ? s.x.icon : ''), ex, power: piece?.power || 0, tier: piece?.tier || 0, tune: piece?.tune || 0, mods: (m.mods || []).find(x => x.slot === slot) || { list: [], used: 0 } };
  };
  const stops = new Set(Object.keys(WEAPON).map(k => weapon(k).stops).filter(Boolean));
  // Campioni dell'attività scelta nella guida (at=): quelli che nessuna arma ferma vanno segnalati.
  const act = m.activity || null, need = new Set(act?.champions || []), missing = [...need].filter(c => !stops.has(c));
  // Scudi dell'attività: si rompono prima con un'arma dello stesso elemento; la sottoclasse aiuta con le abilità, ma non basta da sola.
  const shieldBy = (e) => Object.entries(WEAPON).map(([k]) => weapon(k)).filter(w => w.name && w.element === e).map(w => w.name);
  const shields = (act?.shields || []).map(e => ({ e, by: shieldBy(e), sub: m.sub?.element === e })).map(x => ({ ...x, state: x.by.length ? 'ok' : x.sub ? 'sub' : 'miss' }));
  return { m, picks, aspects, frags, abilities, weapon, armor, stops, act, need, missing, shields, el: ELEMENT[m.sub?.element] || '#9fc0e0', figure: s.sub?.image || m.x?.image || '' };
};

// Potere e grado sotto l'icona, come nell'inventario del gioco.
// Il grado (tier) è fatto a rombi, come in gioco: pieni quelli che ha, vuoti quelli che mancano a cinque.
const lv = (it) => it.name && (it.power || it.tier) ? `<span class="gx-lv">${it.tier ? `<i class="gx-tier t${it.tier}" title="Grado ${it.tier} su 5">${'<u></u>'.repeat(it.tier)}${'<u class="no"></u>'.repeat(Math.max(0, 5 - it.tier))}</i>` : ''}${it.power ? `<em>${it.power}</em>` : ''}</span>` : '';
// Munizioni: una, due o tre pallottole nei colori del gioco. Il nome è nella scheda e per chi usa un lettore di schermo.
const AMMO = { 1: ['primarie', '#f2f2f2'], 2: ['speciali', '#7fe08a'], 3: ['pesanti', '#c79bff'] };
const ammoMark = (n) => AMMO[n] ? `<span class="gx-ammo" style="--am:${AMMO[n][1]}" title="Munizioni ${AMMO[n][0]}">${'<i></i>'.repeat(n)}</span>` : '';
const gunMarks = (it, m) => it.name ? `<span class="gx-marks">${m.elements?.[it.element] ? `<img src="${m.elements[it.element]}" alt="" title="${it.element[0].toUpperCase() + it.element.slice(1)}">` : '<b></b>'}${ammoMark(it.ammo)}</span>` : '';
const gunText = (it) => [it.element, AMMO[it.ammo] && `munizioni ${AMMO[it.ammo][0]}`].filter(Boolean).join(', ');
const lvText = (it) => [it.power ? `potere ${it.power}` : '', it.tier ? `grado ${it.tier}` : ''].filter(Boolean).join(', ');
export const ic = (esc, src, cls = '') => src ? `<img class="${cls}" src="${esc(src)}" alt="" loading="lazy">` : `<span class="${cls} gx-void"></span>`;
// Cambio rapido di sottoclasse, come in gioco: passando sul rombo si apre accanto, a sinistra, un rombo fatto delle icone delle altre sottoclassi
// (una al centro e quattro attorno, punta contro punta). Clic su una: le due icone si scambiano di posto e la sottoclasse si equipaggia
// (resta il resto della build); la vecchia prende il posto lasciato libero. Clic sul rombo grande: la pagina della sottoclasse.
// L'ordine dei posti resta in sessionStorage (per classe), così lo scambio si vede anche dopo il ridisegno.
export const SUBSW_KEY = (cls) => `gx-subsw-${cls}`;
const SUBSW_POS = [[0, 0], [0, -1], [1, 0], [0, 1], [-1, 0]]; // centro, su, destra, giù, sinistra (in rombi)
const subSwap = (s, esc, diamond) => {
  const others = (s.subs || []).filter(o => !o.cur), ids = others.map(o => o.id).sort().join();
  let order = []; try { order = JSON.parse(sessionStorage.getItem(SUBSW_KEY(s.cls)) || '[]'); } catch { /* ordine perso: quello di partenza */ }
  const list = order.slice().sort().join() === ids ? order.map(id => others.find(o => o.id === id)) : others;
  return `<div class="gx-subsw">${diamond}
  <div class="gx-subsw-menu" role="menu" aria-label="Cambia sottoclasse">
    ${list.map((o, i) => { const [x, y] = SUBSW_POS[i] || [-2, i - 5];
      return `<button type="button" role="menuitem" class="gx-subsw-it" style="--el:${ELEMENT[o.el] || '#9fc0e0'};--x:${x};--y:${y}" data-sub-swap="${esc(o.id)}" data-tip="subsw:${esc(o.id)}" aria-label="Equipaggia ${esc(o.name)}">
      <span class="gx-diamond sm">${ic(esc, o.icon)}</span></button>`; }).join('')}
  </div></div>`;
};

// ---------- cornice comune: barra in alto come il menu del gioco, comandi in basso come i suggerimenti dei tasti ----------
export function gameShell(look, s, { esc, actions, guide, hasEquip }) {
  const q = s.query ? `?${s.query}` : '';
  const key = (k, label, attrs) => `<button type="button" ${attrs}><kbd>${k}</kbd>${label}</button>`;
  return `<header class="gx-bar">
      <div class="gx-who">${ic(esc, s.sub?.icon, 'gx-emb')}<span><b>${esc(s.name || s.clsName)}</b><small>${esc(s.clsName)} · ${esc(s.use || 'Builder')}${s.relic ? ` · ${esc(s.relic)}` : ''}</small></span></div>
      <span class="gx-here">${NAMES[look]}</span>
      <nav class="gx-cls" aria-label="Classe">${Object.entries(s.classes).map(([k, l]) => `<a href="${route(look)}?${s.profile ? 'indosso=1&' : ''}c=${k}" class="${Number(k) === s.cls ? 'on' : ''}">${l}</a>`).join('')}</nav>
    </header>
    ${actions ? `<footer class="gx-keys" role="toolbar" aria-label="Comandi della build">
      <a class="gx-guide" href="${esc(guide)}">✦ Guidami</a><a class="gx-guide gx-ask" href="${esc(fromOld(new URLSearchParams(s.query || '')))}">Che ne pensi?</a>
      <span class="bx-tools-msg" aria-live="polite"></span>
      ${key('Z', 'Annulla', `data-act="undo" ${s.canUndo ? '' : 'disabled'}`)}${key('Y', 'Ripeti', `data-act="redo" ${s.canRedo ? '' : 'disabled'}`)}
      ${s.profile ? key('F', 'Dagli equipaggiati', 'data-act="fill"') : ''}${key('R', 'Randomizza', 'data-act="random"')}${key('Canc', 'Svuota', 'data-act="clear-all"')}
      ${key('S', hasEquip ? 'Equipaggia e salva' : 'Salva', 'data-open="fine"')}
    </footer>` : ''}`;
}

export function drawGame(look, s, ctx) { return { personaggio, sottoclasse, modifiche, 'personaggio-braci': personaggio, 'personaggio-arte': personaggio, 'modifiche-arte': modifiche }[look](s, ctx); }

// ---------- braci: particelle lente dietro al Guardiano, nel modo di muoversi dell'elemento ----------
// Solare sale come brace che tremola, Arco scatta in scintille brevi, Vuoto si raccoglie verso il centro, Stasi scende come cristalli,
// Telascura scorre di lato a fili, Prismatico mescola i colori. Con "riduci movimento" resta un'immagine ferma.
const MOTES = {
  solare: { c: ['#ffb347', '#ff7a1a', '#ffd27a'], vy: -0.35, vx: 0.08, r: [1, 2.6], life: [260, 520], flick: 0.6, glow: 14 },
  arco: { c: ['#9fe6ff', '#e9fbff', '#5fc8ff'], vy: -0.2, vx: 0.6, r: [0.6, 1.6], life: [40, 120], flick: 1, glow: 10, jitter: 1.6 },
  vuoto: { c: ['#c39bff', '#8a5cff', '#e3d2ff'], vy: 0, vx: 0, r: [1, 2.4], life: [300, 600], flick: 0.3, glow: 16, pull: 0.0009 },
  stasi: { c: ['#a9c4ff', '#e6efff', '#6f95ff'], vy: 0.22, vx: 0.05, r: [1, 2.4], life: [400, 700], flick: 0.2, glow: 8, shard: true },
  telascura: { c: ['#5ff0b8', '#c9ffe8', '#2fbf88'], vy: -0.05, vx: 0.45, r: [0.8, 1.8], life: [300, 600], flick: 0.3, glow: 10, trail: true },
  prismatico: { c: ['#ff8fd6', '#9fe6ff', '#ffb347', '#c39bff', '#5ff0b8'], vy: -0.25, vx: 0.15, r: [1, 2.2], life: [260, 520], flick: 0.5, glow: 12 },
};
export function embers(root) {
  const cv = document.createElement('canvas');
  cv.className = 'gx-embers'; cv.setAttribute('aria-hidden', 'true');
  root.prepend(cv);
  const ctx = cv.getContext('2d'), still = matchMedia('(prefers-reduced-motion: reduce)').matches, rnd = (a, b) => a + Math.random() * (b - a);
  let kind = MOTES.solare, w = 0, h = 0, dpr = 1, ps = [], raf = 0;
  const size = () => { dpr = Math.min(2, devicePixelRatio || 1); w = cv.clientWidth; h = cv.clientHeight; cv.width = w * dpr; cv.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); };
  const spawn = (fresh) => { const k = kind, life = rnd(...k.life);
    return { x: rnd(0, w), y: fresh ? rnd(0, h) : (k.vy < 0 ? h + 10 : k.vy > 0 ? -10 : rnd(0, h)), vx: rnd(-1, 1) * k.vx + (k.trail ? k.vx : 0), vy: k.vy * rnd(0.5, 1.4),
      r: rnd(...k.r), c: k.c[Math.floor(Math.random() * k.c.length)], age: fresh ? rnd(0, life) : 0, life, ph: rnd(0, 6.28) }; };
  const fill = () => { const n = Math.round(Math.min(110, w * h / 14000)); ps = Array.from({ length: n }, () => spawn(true)); };
  const draw = () => {
    ctx.clearRect(0, 0, w, h); ctx.globalCompositeOperation = 'lighter';
    for (const p of ps) {
      const k = kind, t = p.age / p.life, fade = Math.sin(Math.PI * Math.min(1, t)), flick = 1 - k.flick * 0.5 * (1 + Math.sin(p.age * 0.15 + p.ph));
      const a = Math.max(0, fade * flick) * 0.9;
      ctx.globalAlpha = a; ctx.shadowBlur = k.glow; ctx.shadowColor = p.c; ctx.fillStyle = p.c; ctx.strokeStyle = p.c;
      if (k.shard) { ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.ph + p.age * 0.004); ctx.fillRect(-p.r * 0.5, -p.r * 1.6, p.r, p.r * 3.2); ctx.restore(); }
      else if (k.trail) { ctx.lineWidth = p.r * 0.7; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 18, p.y - p.vy * 18); ctx.stroke(); }
      else { ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.283); ctx.fill(); }
    }
    ctx.globalAlpha = 1; ctx.shadowBlur = 0; ctx.globalCompositeOperation = 'source-over';
  };
  const step = () => {
    if (!document.contains(cv)) return cancelAnimationFrame(raf);
    const k = kind, cx = w / 2, cy = h * 0.45;
    for (let i = 0; i < ps.length; i++) { const p = ps[i];
      p.age++; p.x += p.vx + (k.jitter ? rnd(-k.jitter, k.jitter) : Math.sin(p.age * 0.02 + p.ph) * 0.15); p.y += p.vy;
      if (k.pull) { p.vx += (cx - p.x) * k.pull * 0.05; p.vy += (cy - p.y) * k.pull * 0.05; p.vx *= 0.99; p.vy *= 0.99; }
      if (p.age > p.life || p.y < -20 || p.y > h + 20 || p.x < -20 || p.x > w + 20) ps[i] = spawn(false);
    }
    draw(); raf = requestAnimationFrame(step);
  };
  const ro = new ResizeObserver(() => { size(); fill(); if (still) draw(); });
  ro.observe(cv);
  size(); fill();
  if (still) draw(); else raf = requestAnimationFrame(step);
  return { set(el) { const k = MOTES[el] || MOTES.solare; if (k === kind) return; kind = k; fill(); if (still) draw(); } };
}

// Statistiche: il numero è l'obiettivo, la freccia è quello che aggiungono i frammenti.
// Con armature scelte il numero grande è quello vero (armature + frammenti) e accanto c'è l'obiettivo; senza, resta l'obiettivo.
const realOf = (s) => s.more?.real?.pieces ? s.more.real : null;
const statCol = (s, esc) => { const R = realOf(s); return (s.order || [0, 1, 2, 3, 4, 5]).map(i => { const t = s.targets[i] || 0, v = R?.total[i] ?? 0, ok = !t || v >= t;
  return `<button type="button" class="gx-st ${s.ignored?.has(i) ? 'off' : ''} ${R ? (ok ? 'ok' : 'short') : ''}" data-open="stat" data-tip="stat:${i}"${R && t ? ` style="--fill:${Math.min(100, Math.round(v / t * 100))}%"` : ''}>
  ${R ? `<b>${v}${t ? `<small>/${t}</small>` : ''}</b>` : `<b>${t || '–'}</b>`}<span>${esc(s.statNames[i])}${R?.mods[i] ? `<ins title="Mod da +10">+${R.mods[i]}</ins>` : ''}</span>${s.bonus[i] ? `<em class="${s.bonus[i] < 0 ? 'neg' : ''}">${s.bonus[i] > 0 ? '▲' : '▼'}${Math.abs(s.bonus[i])}</em>` : ''}${R && t ? '<i class="gx-st-bar"></i>' : ''}</button>`; }).join(''); };
const statBars = (s, esc) => (s.order || [0, 1, 2, 3, 4, 5]).map(i => { const R = realOf(s), b = s.bonus[i] || 0;
  if (R) { const v = R.total[i], t = s.targets[i] || 0, m = R.mods[i] || 0;
    return `<div class="gx-bar-st real ${s.ignored?.has(i) ? 'off' : ''} ${t && v < t ? 'short' : ''}" data-tip="stat:${i}"><span>${esc(s.statNames[i])}</span><i><u style="width:${Math.min(100, (v - m) / 2)}%"></u>${m ? `<ins class="mod" style="left:${Math.min(100, (v - m) / 2)}%;width:${Math.min(100, m / 2)}%"></ins>` : ''}${t ? `<s style="left:${Math.min(100, t / 2)}%"></s>` : ''}</i><b>${v}</b>${m ? `<em>+${m}</em>` : '<em></em>'}</div>`; }
  const t = s.targets[i] || 0;
  return `<div class="gx-bar-st ${s.ignored?.has(i) ? 'off' : ''}" data-tip="stat:${i}"><span>${esc(s.statNames[i])}</span><i><u style="width:${Math.min(100, t / 2)}%"></u>${b > 0 ? `<ins style="left:${Math.min(100, t / 2)}%;width:${Math.min(100, b / 2)}%"></ins>` : ''}<s></s></i><b>${t || '–'}</b>${b ? `<em class="${b < 0 ? 'neg' : ''}">${b > 0 ? '▲' : '▼'}${Math.abs(b)}</em>` : '<em></em>'}</div>`; }).join('');

/** Quanti obiettivi di statistiche sono raggiunti. */
const goalWords = (s, R) => { const l = s.targets.map((t, i) => [t || 0, R.total[i], i]).filter(([t, , i]) => t && !s.ignored?.has(i)); return l.length ? `${l.filter(([t, v]) => v >= t).length} di ${l.length} obiettivi` : 'nessun obiettivo'; };
/** I set: quanti pezzi indossi e, se è un traguardo della build, quanti ne servono. */
const setList = (s) => { const on = s.setBonus || [], want = s.setGoal || []; return [...on.map(b => ({ ...b, want: want.find(w => w.h === b.h)?.want || 0 })), ...want.filter(w => !on.some(b => b.h === w.h))]; };

// ---------- 1 · Personaggio ----------
function personaggio(s, { esc }) {
  const P = parts(s), go = (l) => goto(s, l);
  const slot = (it, label, gs = '') => `<button type="button" class="gx-slot ${it.ex ? 'ex' : ''} ${it.empty || !it.name ? 'empty' : ''}" data-open="${it.open}"${gs ? ` data-gun-slot="${gs}"` : ''} data-tip="${it.tip}" aria-label="${esc(label)}: ${esc(it.name || 'vuoto')}${gunText(it) ? `, ${gunText(it)}` : ''}${lvText(it) ? `, ${lvText(it)}` : ''}">${it.name ? ic(esc, it.icon) + gunMarks(it, P.m) + lv(it) : `<small>${esc(label)}</small>`}</button>`;
  const total = s.targets.reduce((a, v) => a + (v || 0), 0), R = realOf(s), have = R ? R.total.reduce((a, v) => a + v, 0) : 0;
  return `<div class="gx-stage gx-p" style="--el:${P.el}">
    <div class="gx-floor"></div>
    ${P.figure ? `<div class="gx-figure" style="--fig:url('${esc(P.figure)}')"></div>` : ''}
    <div class="gx-p-left">
      ${subSwap(s, esc, `<a class="gx-diamond" href="${esc(go('sottoclasse'))}" aria-label="Sottoclasse: ${esc(s.sub?.name || 'da scegliere')} · apri la pagina">${ic(esc, s.sub?.icon)}</a>`)}
      ${Object.entries(WEAPON).map(([k, l]) => slot(P.weapon(k), l, k)).join('')}
      <button type="button" class="gx-slot relic ${s.relic ? '' : 'empty'}" data-open="manuf" data-tip="relic" aria-label="Manufatto">${s.relic ? ic(esc, P.m.relic?.icon) : '<small>Manufatto</small>'}</button>
    </div>
    <div class="gx-p-champ" aria-label="Campioni che le armi fermano">${Object.keys(WEAPON).map(k => { const c = P.weapon(k).stops || 0;
      return `<span class="gx-champ ${c ? '' : 'none'}" data-tip="champ:${k}" tabindex="0" aria-label="${WEAPON[k]}: ${c ? CHAMP[c][1] : 'nessun campione'}">${c ? ic(esc, P.m.champs?.[c]) : '<i></i>'}</span>`; }).join('')}
      <span class="gx-champ-all ${P.missing.length ? 'alert' : ''}" data-tip="champ:all" tabindex="0" aria-label="${P.missing.length ? `Mancano: ${P.missing.map(c => CHAMP[c][1]).join(', ')}` : 'Campioni che puoi fermare'}">${[1, 2, 3].map(c => `<i class="${P.stops.has(c) ? 'on' : ''} ${P.need.has(c) ? (P.stops.has(c) ? 'need' : 'miss') : ''}">${ic(esc, P.m.champs?.[c])}</i>`).join('')}${P.missing.length ? '<b class="gx-champ-warn">!</b>' : ''}</span>
      ${P.shields.length ? `<span class="gx-shields ${P.shields.some(x => x.state === 'miss') ? 'alert' : ''}" data-tip="shield:all" tabindex="0" aria-label="Scudi: ${P.shields.map(x => `${x.e}${x.state === 'miss' ? ' scoperto' : ''}`).join(', ')}"><small>Scudi</small>${P.shields.map(x => `<i class="${x.state}" style="--sh:${ELEMENT[x.e] || '#fff'}">${ic(esc, P.m.elements?.[x.e])}</i>`).join('')}${P.shields.some(x => x.state === 'miss') ? '<b class="gx-champ-warn">!</b>' : ''}</span>` : ''}
    </div>
    <a class="gx-edge right" href="${esc(go('modifiche'))}" aria-label="Modifiche"><kbd>E</kbd><b>⚙</b><span>Modifiche</span></a>
    <div class="gx-p-right">
      <button type="button" class="gx-power" data-open="stat" data-tip="stat:total">${R ? `<small>Statistiche</small><b><i>◆</i>${have}</b><em>${goalWords(s, R)} · ${R.pieces}/5 pezzi · ${R.modCount ? `${R.modCount} mod +10` : 'senza mod +10'}${R.grown ? ' · capolavoro' : ''}</em>` : `<small>Obiettivi</small><b><i>◆</i>${total || '–'}</b>`}</button>
      <div class="gx-stwrap">${s.follow?.can ? `<button type="button" class="gx-follow ${s.follow.on ? 'on' : ''}" data-follow data-tip="follow" aria-pressed="${s.follow.on}">${s.follow.on ? 'Ti avviso ✓' : 'Avvisami'}<small>${s.follow.on ? 'se trovi un\'armatura migliore, con BlueGhost aperto' : 'quando un\'armatura nuova mi avvicina'}</small></button>` : ''}<div class="gx-stcol">${statCol(s, esc)}</div>${setList(s).map(b => `<span class="gx-set ${b.want ? b.n >= b.want ? 'on' : 'short' : b.on ? 'on' : ''}" tabindex="0" data-tip="set:${b.h}" aria-label="${esc(b.name)}, ${b.want ? `${b.n} di ${b.want} pezzi` : `${b.n} pezzi`}"><b>${b.n}${b.want ? `<i>/${b.want}</i>` : ''}</b><small>${esc(b.name)}</small></span>`).join('')}
        </div>
      <div class="gx-p-armor">${Object.entries(ARMOR).map(([k, l]) => { const a = P.armor(k);
        return `<button type="button" class="gx-slot ${a.ex ? 'ex' : ''} ${a.name ? '' : 'empty'}" data-open="armatura" data-slot="${k}" data-tip="armor:${k}" aria-label="${l}: ${esc(a.name || 'vuoto')}${lvText(a) ? `, ${lvText(a)}` : ''}">${a.name ? ic(esc, a.icon) + lv(a) : `<small>${l}</small>`}<span class="gx-pips">${[0, 1, 2].map(n => `<i class="${a.mods.list[n] ? 'on' : ''}"></i>`).join('')}</span></button>`; }).join('')}</div>
    </div>
    <button type="button" class="gx-banner" data-open="piano"><span>${esc(s.sub?.name || 'Scegli la sottoclasse')}</span><small>${esc([P.act ? `${P.act.name}, ${P.act.label}` : '', s.use, ...(s.needs || [])].filter(Boolean).join(' · ') || (s.worn ? 'Quello che indossi adesso: tocca una casella per cambiarla' : 'Per cosa ti serve?'))}</small></button>
  </div>`;
}

// ---------- 2 · Sottoclasse ----------
function sottoclasse(s, { esc }) {
  const P = parts(s), back = `<a class="gx-edge left" href="${esc(goto(s, 'personaggio'))}" aria-label="Torna al personaggio"><kbd>Esc</kbd><b>‹</b><span>Personaggio</span></a>`;
  // Ogni casella sa di quale posto è (k) e cosa contiene: il suo menu mostra solo le alternative di quel posto.
  const cell = (p) => `<button type="button" class="gx-cell" data-open="sotto" data-sock="${p.k}" data-old="${p.hash}" data-tip="pick:${p.i}" aria-label="${esc(p.type)}: ${esc(p.name)}">${ic(esc, p.icon)}</button>`;
  const S = P.m.sockets || [], used = (k) => P.picks.filter(p => p.k === k).length;
  const hole = (x) => Array(Math.max(0, x.max - used(x.k))).fill(`<button type="button" class="gx-cell empty" data-open="sotto" data-sock="${x.k}" data-old="" aria-label="${esc(x.label)}: posto libero"><small>${esc(/movimento/i.test(x.label) ? 'Salto' : /classe/i.test(x.label) ? 'Classe' : /corpo/i.test(x.label) ? 'Corpo a corpo' : x.label.split(' ')[0])}</small></button>`).join('');
  const holes = (f) => S.filter(f).map(hole).join('');
  const group = (t, list, empty, wide = '') => `<section class="gx-grp ${wide}"><h2>${t}</h2><div class="gx-cells">${list.map(cell).join('')}${empty}</div></section>`;
  return `<div class="gx-stage gx-s" style="--el:${P.el};--art:${s.sub?.image ? `url('${esc(s.sub.image)}')` : 'none'}">
    <header class="gx-s-head"><span class="gx-mini-dia">${ic(esc, s.sub?.icon)}</span><div><h1>${esc(s.sub?.name || 'Scegli la sottoclasse')}</h1><small>Sottoclasse - ${esc(s.clsName)}</small></div></header>
    <button type="button" class="gx-bigdia" data-open="sotto" data-sock="" data-old="" data-tip="sub" aria-label="Cambia sottoclasse">${ic(esc, s.sub?.icon)}<i></i><i></i></button>
    <div class="gx-s-grid">
      ${!s.sub ? '<p class="gx-s-none">Scegli la sottoclasse dal rombo: poi qui trovi super, abilità, nature e frammenti.</p>' : `${group('Abilità', P.abilities, holes(x => x.count === 1))}
      ${group('Nature', P.aspects, holes(x => x.count > 1 && !x.cap))}
      ${group('Frammenti', P.frags, holes(x => x.cap) || (P.frags.length ? '' : '<p class="gx-s-none">I posti li danno le nature: scegli prima quelle.</p>'), 'wide')}`}
    </div>
    <div class="gx-s-stats">${statCol(s, esc)}</div>
    ${back}
    <div class="gx-s-with">
      <small>Con questa sottoclasse</small>
      <button type="button" data-open="exoA" data-tip="x">${ic(esc, s.x?.icon)}<span><b>${esc(s.x?.name || 'Armatura esotica')}</b><em>${esc(P.m.x?.type || 'Da scegliere')}</em></span></button>
      <button type="button" data-open="exoW" data-tip="w">${ic(esc, s.w?.icon)}<span><b>${esc(s.w?.name || 'Arma esotica')}</b><em>${esc(P.m.w?.type || 'Da scegliere')}</em></span></button>
    </div>
  </div>`;
}

// ---------- 3 · Modifiche e manufatto ----------
function modifiche(s, { esc, sub }) {
  const P = parts(s), tab = sub === 'manufatto' ? 'manufatto' : 'armatura';
  const back = `<a class="gx-edge left" href="${esc(goto(s, 'personaggio'))}" aria-label="Torna al personaggio"><kbd>Esc</kbd><b>‹</b><span>Personaggio</span></a>`;
  // Mod da +10: un posto per pezzo dopo le mod da combattimento; si apre la scelta delle sei statistiche. Senza energia il posto è barrato.
  const SM = P.m.statMods || [], slotIx = (k) => Object.keys(ARMOR).indexOf(k);
  const energy = (k) => { const e = SM[slotIx(k)]; return e ? `${e.used + (e.stat != null ? e.cost : 0)}/${e.cap}` : `${P.armor(k).mods.used || 0}/11`; };
  // Correzioni: spostare le +10 che non ci stanno, riempire i posti liberi dove mancano punti.
  const fixBar = () => { const R = realOf(s); if (!SM.length) return '';
    const over = SM.filter(e => e.stat != null && !e.room).length, free = SM.filter(e => e.stat == null && e.room).length;
    const short = R ? (s.order || [0, 1, 2, 3, 4, 5]).filter(i => !s.ignored?.has(i) && (s.targets[i] || 0) > R.total[i]) : [];
    const movable = Math.min(over, free);
    if (!over && !(free && short.length)) return '<p class="gx-smod-fix ok">Mod da +10 a posto: tutte ci stanno' + (free ? ', e le statistiche sono già all\'obiettivo.' : '.') + '</p>';
    return `<div class="gx-smod-fix">
      ${over && movable ? `<button type="button" data-act="smod-move"><b>Sposta le mod che non ci stanno</b><small>${movable} su ${over} su un pezzo con energia libera</small></button>` : ''}
      ${over && movable < over ? `<button type="button" class="drop" data-act="smod-drop"><b>Togli ${over - movable === 1 ? 'la mod' : `le ${over - movable} mod`} che non ci ${over - movable === 1 ? 'sta' : 'stanno'}</b><small>${movable ? 'Per le altre non c\'è energia libera' : 'Nessun pezzo ha energia libera'}: in gioco non si potrebbero inserire</small></button>` : ''}
      ${free && short.length ? `<button type="button" data-act="smod-fill"><b>Metti le +10 dove mancano</b><small>${free} posti liberi · ${short.slice(0, 3).map(i => esc(s.statNames[i])).join(', ')}</small></button>` : ''}
    </div>`; };
  const statSlot = (k) => { const e = SM[slotIx(k)]; if (!e) return ''; const on = e.stat != null, fits = on || e.room, over = on && !e.room;
    return `<span class="gx-smod-wrap"><button type="button" class="gx-smod ${on ? 'on' : ''} ${fits ? '' : 'full'} ${over ? 'over' : ''}" data-smod-open data-tip="smod:${k}" aria-haspopup="true" aria-label="Mod da +10 ${ARMOR[k]}: ${on ? s.statNames[e.stat] : 'nessuna'}">
      ${on ? `<b>+10</b><small>${esc(s.statNames[e.stat])}</small>` : `<b>+10</b><small>${fits ? 'Statistica' : 'Energia'}</small>`}</button>
      <span class="gx-smod-menu" role="menu">${s.statNames.map((n, i) => `<button type="button" role="menuitem" data-stat-mod="${k}:${i}" class="${e.stat === i ? 'on' : ''}" ${fits || e.stat === i ? '' : 'disabled'}>${esc(n)} +10</button>`).join('')}
        ${on ? `<button type="button" role="menuitem" data-stat-mod="${k}:" class="off">Togli</button>` : ''}</span></span>`; };
  const tabs = `<nav class="gx-tabs" role="tablist"><kbd>Q</kbd>${[['armatura', 'Armatura'], ['manufatto', 'Manufatto']].map(([k, l]) => `<button type="button" role="tab" aria-selected="${k === tab}" data-gx-tab="${k}">${l}</button>`).join('')}<kbd>E</kbd></nav>`;
  if (tab === 'manufatto') {
    const R = P.m.relic, on = R ? R.tiers.flatMap((t, ti) => t.perks.map((p, pi) => ({ ...p, ti, pi }))).filter(p => p.on) : [];
    const cell = (p, ti, pi) => `<button type="button" class="gx-art ${p.on ? 'on' : ''}" data-open="manuf" data-tip="art:${ti}:${pi}">${ic(esc, p.icon)}</button>`;
    return `<div class="gx-stage gx-m gx-relic">
      ${tabs}${back}
      ${R ? `<div class="gx-relic-art">${ic(esc, R.icon)}</div>
      <header class="gx-m-head relic">${ic(esc, R.icon, 'gx-m-ic')}<div><h1>${esc(R.name)}</h1><small>Manufatto · ${on.length}/7 caratteristiche</small></div></header>
      <div class="gx-art-grid">
        <div class="gx-art-row applied"><span>Applicate</span>${on.map(p => cell(p, p.ti, p.pi)).join('')}${Array(Math.max(0, 7 - on.length)).fill('<button type="button" class="gx-art empty" data-open="manuf"></button>').join('')}</div>
        ${R.tiers.map((t, ti) => ({ t, ti })).reverse().map(({ t, ti }) => `<div class="gx-art-row"><span>${'◆'.repeat(t.grade)}</span>${t.perks.map((p, pi) => cell(p, ti, pi)).join('')}</div>`).join('')}
      </div>` : `<header class="gx-m-head relic"><div><h1>Nessun manufatto</h1><small>Sette posti per le caratteristiche stagionali</small></div></header><button type="button" class="bx-cta gx-m-cta" data-open="manuf">Scegli il manufatto</button>`}
    </div>`;
  }
  return `<div class="gx-stage gx-m" style="--el:${P.el}">
    ${tabs}${back}
    <header class="gx-m-head"><span class="gx-gear">⚙</span><div><h1>Personalizzazione delle modifiche</h1><small>Personalizzazione // Panoramica armatura</small></div></header>
    <div class="gx-tree">
      <button type="button" class="gx-root" data-open="exoA" data-tip="x" aria-label="Armatura esotica">${ic(esc, s.x?.icon)}</button>
      ${Object.entries(ARMOR).map(([k, l]) => { const a = P.armor(k);
        return `<div class="gx-branch"><i class="gx-glyph" title="${l}">${GLYPH[k]}</i>
          <button type="button" class="gx-slot ${a.ex ? 'ex' : ''} ${a.name ? '' : 'empty'}" data-open="armatura" data-slot="${k}" data-tip="armor:${k}" aria-label="${l}${lvText(a) ? `, ${lvText(a)}` : ''}">${ic(esc, a.icon)}${a.tier ? `<i class="gx-g t${a.tier}">G${a.tier}</i>` : ''}<b class="${(SM[slotIx(k)]?.stat != null && !SM[slotIx(k)].room) ? 'neg' : ''}">${energy(k)}</b></button>
          <span class="gx-wire"></span>
          ${[0, 1, 2].map(n => { const m = a.mods.list[n]; return `<button type="button" class="gx-mod ${m ? '' : 'empty'}" data-open="mod" data-mod-slot="${k}" data-mod-n="${n}" ${m ? `data-tip="mod:${k}:${n}"` : 'aria-label="Posto libero"'}>${m ? ic(esc, m.icon) : '+'}</button>`; }).join('')}
          ${statSlot(k)}
        </div>`; }).join('')}
      ${fixBar()}
    </div>
    <aside class="gx-m-side">
      ${P.figure ? `<div class="gx-figure" style="--fig:url('${esc(P.figure)}')"></div>` : ''}
      <div class="gx-m-sub"><b>${esc(s.sub?.name || 'Sottoclasse')}</b>${subSwap(s, esc, `<a class="gx-diamond sm" href="${esc(goto(s, 'sottoclasse'))}" aria-label="Sottoclasse: ${esc(s.sub?.name || 'da scegliere')} · apri la pagina">${ic(esc, s.sub?.icon)}</a>`)}</div>
      <div class="gx-m-abil">${P.aspects.concat(P.abilities.slice(0, 1)).map(p => `<button type="button" data-open="sotto" data-sock="${p.k}" data-old="${p.hash}" data-tip="pick:${p.i}" aria-label="${esc(p.type)}: ${esc(p.name)}">${ic(esc, p.icon)}</button>`).join('')}
        <button type="button" class="gx-slot relic sm" data-open="manuf" data-tip="relic">${ic(esc, P.m.relic?.icon)}</button></div>
      <button type="button" class="gx-m-stats" data-open="stat">${statBars(s, esc)}</button>
    </aside>
  </div>`;
}

// ---------- armi che coprono quello che manca (in cima al cassetto "Armi") ----------
// Scudi e campioni dell'attività che nessuna arma copre: le tue armi che li coprono, prima quelle che ne coprono di più
// senza scoprire altro. Un'esotica al posto di un'altra lascia vuoto lo slot dell'esotica di prima.
export function weaponHelp(s, { esc }) {
  const P = parts(s), gaps = [...P.missing.map(c => ({ k: `c${c}`, c })), ...P.shields.filter(x => x.state === 'miss').map(x => ({ k: `e${x.e}`, e: x.e }))];
  if (!P.act || !gaps.length) return '';
  const needs = [...[...P.need].map(c => ({ k: `c${c}`, c })), ...P.shields.map(x => ({ k: `e${x.e}`, e: x.e }))];
  const covers = (w, n) => w && (n.c ? w.stops === n.c : w.element === n.e);
  const now = Object.fromEntries(Object.keys(WEAPON).map(k => [k, P.weapon(k)]));
  const covered = (set) => needs.filter(n => Object.values(set).some(w => w?.name && covers(w, n))).map(n => n.k);
  const before = new Set(covered(now));
  const rows = (P.m.armory || []).map(w => {
    const set = { ...now, [w.slot]: w }, exSlot = Object.keys(WEAPON).find(k => now[k]?.ex);
    if (w.exotic && exSlot && exSlot !== w.slot) set[exSlot] = null;
    const after = new Set(covered(set)), gain = gaps.filter(g => after.has(g.k) && covers(w, g)), lost = [...before].filter(k => !after.has(k));
    return { w, gain, lost, out: now[w.slot]?.name || '', emptied: w.exotic && exSlot && exSlot !== w.slot ? now[exSlot].name : '' };
  }).filter(r => r.gain.length && r.w.name !== r.out).sort((a, b) => (b.gain.length - b.lost.length * 2) - (a.gain.length - a.lost.length * 2) || b.w.power - a.w.power).slice(0, 6);
  const tag = (n) => n.c ? `<i class="gx-wh-tag">${ic(esc, P.m.champs?.[n.c])}${CHAMP[n.c][1]}</i>` : `<i class="gx-wh-tag" style="--sh:${ELEMENT[n.e]}">${ic(esc, P.m.elements?.[n.e])}scudi ${n.e}</i>`;
  const name = (n) => n.c ? CHAMP[n.c][1] : `scudi ${n.e}`;
  return `<section class="gx-wh"><header><b>Scoperto in ${esc(P.act.name)}</b><small>${esc(P.act.label)} · ${gaps.map(name).join(', ')}</small></header>
    ${rows.length ? `<div class="gx-wh-list">${rows.map(r => `<button type="button" class="gx-wh-row ${r.w.exotic ? 'ex' : ''}" data-gun-pick="${esc(r.w.id)}">
      ${ic(esc, r.w.icon, 'gx-pk-ic')}<span class="gx-pk-t"><b>${esc(r.w.name)}</b><small>${esc([WEAPON[r.w.slot], r.w.type, r.w.exotic ? 'Esotica' : ''].filter(Boolean).join(' · '))}</small>
      <small class="gx-wh-swap">${r.out ? `al posto di ${esc(r.out)}` : 'slot vuoto'}${r.emptied ? ` · toglie ${esc(r.emptied)}` : ''}${r.lost.length ? ` · <em>scopre ${r.lost.map(k => name(needs.find(n => n.k === k))).join(', ')}</em>` : ''}</small></span>
      <span class="gx-wh-tags">${r.gain.map(tag).join('')}</span></button>`).join('')}</div>` : '<p class="gx-pk-none">Nessuna delle tue armi copre quello che manca: cercane una qui sotto, o usa le caratteristiche del manufatto.</p>'}
    <p class="gx-pk-foot">Un clic la mette nella build con i suoi perk. Più sotto: tutte le esotiche e le altre armi.</p></section>`;
}

// ---------- l'armeria (nel cassetto "Armi") ----------
// Non un elenco: in alto i tre slot, al centro la vetrina con l'arma in uso (foto, telaio, perk), sotto la rastrelliera
// con le tue armi per quello slot, divise per tipo e mostrate con la loro foto. L'elenco di tutto il gioco resta dietro un pulsante.
export function armeria(s, slot, { esc }) {
  const P = parts(s), cur = WEAPON[slot] ? slot : 'kinetic', w = P.weapon(cur), rack = (P.m.rack || []).filter(r => r.slot === cur);
  const tabs = `<nav class="gx-arm-tabs" aria-label="Slot delle armi">${Object.entries(WEAPON).map(([k, l]) => { const x = P.weapon(k);
    return `<button type="button" class="${k === cur ? 'cur' : ''} ${x.ex ? 'ex' : ''}" data-arm-slot="${k}" aria-pressed="${k === cur}">${ic(esc, x.icon)}<span><small>${l}</small><b>${esc(x.name || 'Vuoto')}</b></span></button>`; }).join('')}</nav>`;
  const mine = rack.find(r => r.name === w.name), shot = mine?.shot || (w.ex ? P.m.w?.image : '') || '';
  const eff = w.ex ? (P.m.w?.desc || '').split('\n')[0] : '';
  const show = w.name ? `<section class="gx-arm-show ${w.ex ? 'ex' : ''} ${shot ? 'pic' : ''}"${shot ? ` style="--pic:url('${esc(shot)}')"` : ''}>
      <i class="gx-arm-badge">In uso</i>
      <div class="gx-arm-id">${ic(esc, w.icon)}<span><small>${esc([w.type, w.element, w.ex ? 'Esotica' : ''].filter(Boolean).join(' · '))}${mine?.power ? ` · <em>${mine.power}</em>` : ''}</small><b>${esc(w.name)}</b></span></div>
      ${w.frame ? `<p class="gx-arm-frame">${esc(w.frame)}</p>` : ''}
      ${(w.perks || []).length ? `<ul class="gx-arm-perks">${w.perks.map(p => `<li title="${esc((p.desc || '').split('\n')[0])}">${ic(esc, p.icon)}<span>${esc(p.name)}</span></li>`).join('')}</ul>` : eff ? `<p class="gx-arm-eff">${esc(eff)}</p>` : ''}
    </section>` : `<section class="gx-arm-show empty"><b>Slot ${WEAPON[cur].toLowerCase()} vuoto</b><small>Scegli un'arma dalla rastrelliera qui sotto.</small></section>`;
  const order = (a, b) => (b.name === w.name) - (a.name === w.name) || b.exotic - a.exotic || b.power - a.power || a.name.localeCompare(b.name);
  const groups = new Map(); for (const r of [...rack].sort(order)) { if (!groups.has(r.type)) groups.set(r.type, []); groups.get(r.type).push(r); }
  const tile = (r) => `<button type="button" class="gx-arm-tile ${r.exotic ? 'ex' : ''} ${r.name === w.name ? 'on' : ''} ${r.shot ? 'pic' : ''}" data-gun-pick="${esc(r.id)}" data-arm-find="${esc(`${r.name} ${r.type} ${r.element}`.toLowerCase())}"${r.shot ? ` style="--pic:url('${esc(r.shot)}')"` : ''} aria-pressed="${r.name === w.name}">
      ${r.name === w.name ? '<i class="gx-arm-on">In uso</i>' : ''}
      <span class="gx-arm-tile-t">${ic(esc, r.icon)}<span><b>${esc(r.name)}</b><small>${r.elIcon ? ic(esc, r.elIcon, 'gx-arm-el') : ''}${r.power ? `<em>${r.power}</em>` : ''}${r.tier ? ` · G${r.tier}` : ''}${r.copies > 1 ? ` · ${r.copies} copie` : ''}</small></span></span></button>`;
  const rackHtml = !s.profile ? '<p class="gx-pk-none">Per vedere la tua rastrelliera <a href="#/me">accedi con Bungie</a>. Puoi comunque scegliere tra tutte le armi del gioco.</p>'
    : rack.length ? `<div class="gx-arm-rack-h"><b>La tua rastrelliera</b><small>${rack.length} armi ${({ kinetic: 'cinetiche', energy: 'energetiche', power: 'pesanti' })[cur]}</small><input type="search" data-arm-q placeholder="Cerca per nome, tipo o elemento" aria-label="Cerca nella rastrelliera"></div>
      ${[...groups].map(([t, l]) => `<section class="gx-arm-shelf"><h4>${esc(t || 'Altro')}<small>${l.length}</small></h4><div class="gx-arm-grid">${l.map(tile).join('')}</div></section>`).join('')}`
    : '<p class="gx-pk-none">Non hai armi per questo slot.</p>';
  // Quello che l'attività chiede e le armi non coprono: una riga che si apre, per non coprire la rastrelliera.
  const help = weaponHelp(s, { esc }), head = help.match(/<header>([\s\S]*?)<\/header>/);
  const need = help ? `<details class="gx-arm-need"><summary>${head ? head[1] : 'Cosa manca nell\'attività'}</summary>${help.replace(/<header>[\s\S]*?<\/header>/, '')}</details>` : '';
  return `<section class="gx-arm">${tabs}${show}${need}${rackHtml}
    <button type="button" class="gx-arm-all" data-arm-all>Tutte le armi del gioco, anche quelle che non hai</button></section>`;
}

// ---------- scelta dell'armatura pezzo per pezzo (nel cassetto "Armature") ----------
// In alto i cinque slot, sotto le armature tue per quello scelto: come la colonna dell'inventario quando premi su un pezzo in gioco.
export function armorPicker(s, slot, { esc }) {
  // Armeria delle armature: in alto i cinque pezzi, al centro la vetrina del pezzo in uso (foto, statistiche, mod),
  // sotto i tuoi pezzi per quello slot come foto, con il totale e le sei statistiche. Le esotiche del gioco e l'ottimizzatore restano dietro un pulsante.
  const P = parts(s), own = P.m.owned || {}, cur = ARMOR[slot] ? slot : 'helmet', list = own[cur] || [], a = P.armor(cur), on = list.find(p => p.on);
  const want = (i) => (s.targets[i] || 0) > 0;
  const tabs = `<nav class="gx-arm-tabs n5" aria-label="Pezzi dell'armatura">${Object.entries(ARMOR).map(([k, l]) => { const x = P.armor(k);
    return `<button type="button" class="${k === cur ? 'cur' : ''} ${x.ex ? 'ex' : ''}" data-pick-slot="${k}" aria-pressed="${k === cur}" title="${esc(x.name || l)}">${ic(esc, x.icon)}<span><small>${l}</small><b>${esc(x.name || 'Vuoto')}</b></span></button>`; }).join('')}</nav>`;
  const bars = (base, big) => `<span class="gx-arm-stats ${big ? 'big' : ''}">${(base || []).map((v, i) => `<i class="${want(i) ? 'want' : ''} ${v >= 20 ? 'hi' : ''}" title="${esc(s.statNames[i])} ${v}"><em>${esc(big ? s.statNames[i] : s.statNames[i].slice(0, 3))}</em><u style="--v:${Math.min(100, v / 0.3)}%"></u><b>${v}</b></i>`).join('')}</span>`;
  const shot = on?.shot || '', eff = a.ex ? (P.m.x?.desc || '').split('\n')[0] : '', mods = a.mods?.list || [];
  const show = a.name ? `<section class="gx-arm-show gx-arm-show-a ${a.ex ? 'ex' : ''} ${shot ? 'pic' : ''}"${shot ? ` style="--pic:url('${esc(shot)}')"` : ''}>
      <i class="gx-arm-badge">In uso</i>
      <div class="gx-arm-id">${ic(esc, a.icon)}<span><small>${esc([ARMOR[cur], a.ex ? 'Esotica' : 'Leggendaria', on?.tier ? `grado ${on.tier}` : '', on?.set].filter(Boolean).join(' · '))}</small><b>${esc(a.name)}</b></span>${on ? `<span class="gx-arm-tot">${on.total}<small>totale</small></span>` : ''}</div>
      ${eff ? `<p class="gx-arm-eff">${esc(eff)}</p>` : ''}
      ${on ? bars(on.base, true) : ''}
      ${mods.length ? `<ul class="gx-arm-perks">${mods.map(m => `<li title="${esc((m.desc || '').split('\n')[0])}">${ic(esc, m.icon)}<span>${esc(m.name)}</span></li>`).join('')}</ul>` : ''}
    </section>` : `<section class="gx-arm-show empty"><b>${ARMOR[cur]}: vuoto</b><small>Scegli un pezzo qui sotto.</small></section>`;
  if (!s.profile) return `<section class="gx-arm gx-arm-a">${tabs}${show}<p class="gx-pk-none">Per scegliere tra le tue armature <a href="#/me">accedi con Bungie</a>.</p>
    <button type="button" class="gx-arm-all" data-arm-all>Tutte le esotiche del gioco e la ricerca del set migliore</button></section>`;
  const tile = (p) => `<button type="button" class="gx-arm-tile gx-arm-tile-a ${p.exotic ? 'ex' : ''} ${p.on ? 'on' : ''} ${p.shot ? 'pic' : ''}" data-piece="${esc(p.id)}" data-slot="${cur}" data-arm-find="${esc(`${p.name} ${p.set} ${p.model}`.toLowerCase())}"${p.shot ? ` style="--pic:url('${esc(p.shot)}')"` : ''} aria-pressed="${p.on}">
      ${p.on ? '<i class="gx-arm-on">In uso</i>' : p.tier ? `<i class="gx-arm-tier">G${p.tier}</i>` : ''}<i class="gx-arm-sum">${p.total}</i>
      <span class="gx-arm-tile-t">${ic(esc, p.icon)}<span><b>${esc(p.name)}</b><small>${esc([p.power ? `◆ ${p.power}` : '', p.set || (p.exotic ? 'Esotica' : p.model || 'Leggendaria')].filter(Boolean).join(' · '))}</small></span></span>
      ${bars(p.base)}</button>`;
  const shelves = [['Esotiche', list.filter(p => p.exotic)], ['Leggendarie', list.filter(p => !p.exotic)]].filter(([, l]) => l.length);
  return `<section class="gx-arm gx-arm-a">${tabs}${show}
    ${list.length ? `<div class="gx-arm-rack-h"><b>I tuoi pezzi</b><small>${list.length} · ${ARMOR[cur].toLowerCase()}</small><input type="search" data-arm-q placeholder="Cerca per nome o set" aria-label="Cerca tra i tuoi pezzi"></div>
      ${shelves.map(([t, l]) => `<section class="gx-arm-shelf"><h4>${t}<small>${l.length}</small></h4><div class="gx-arm-grid">${l.map(tile).join('')}</div></section>`).join('')}` : '<p class="gx-pk-none">Non hai armature per questo slot.</p>'}
    <button type="button" class="gx-arm-all" data-arm-all>Tutte le esotiche del gioco e la ricerca del set migliore</button></section>`;
}

// ---------- la scheda dell'attività (nel cassetto "Attività") ----------
// Come la schermata di lancio di una missione: l'arte dell'attività, le difficoltà, le minacce che la build copre o no;
// sotto il ruolo, cosa ti aspetta e da cosa ti difendi, a tessere. "Cambia" apre le segrete e le incursioni con la loro arte.
let ACTS = null;
export const loadActs = () => ACTS ? Promise.resolve(ACTS) : fetch('/api/brief').then(r => r.json()).then(l => (ACTS = Array.isArray(l) ? l : [])).catch(() => (ACTS = []));
// Gli incontri di un'attività, come li raccontano le guide della community: il gioco non li elenca né dice cosa c'è in ognuno.
// Solo fatti letti nelle fonti indicate; nomi dei boss e delle armi come nel gioco in italiano. "u" e "q" sono il ruolo e le esigenze che la build prende per quell'incontro.
const ENC = {
  'Comando del Vespro': {
    sources: [['The Game Post', 'https://thegamepost.com/destiny-2-vespers-host-dungeon-guide/'], ['Destinypedia', 'https://www.destinypedia.com/Vesper%27s_Host']],
    list: [
      { name: 'Imbarco', kind: 'Percorso', u: 'i', q: 'o', face: 'Caduti invisibili. Chi porta un potenziamento lo deve depositare entro un minuto, o muore; i pannelli giusti si segnano e si colpiscono in due.' },
      { name: 'Attivazione', kind: 'Meccanica', u: 'i', q: 'oe', face: 'Tre nuclei da portare nei contenitori: chi li porta accumula radiazioni, e a 10 muore. Ogni nucleo depositato fa entrare un Brig, l\'ultimo più resistente.', tip: 'Le guide consigliano una build che controlla la folla, con danni rapidi tenuti per i Brig.' },
      { name: 'Infiltrazione', kind: 'Percorso', u: 'i', q: 'o', face: 'Raneiks, l\'Unione, ti insegue ed è invulnerabile: se ti vede hai 5 secondi per coprirti. Porte che consumano cariche e cinque nuclei da portare in ordine.' },
      { name: 'Raneiks, l\'Unione', kind: 'Boss', u: 'd', q: 'c', dps: true, face: 'Un servitore fatto di servitori, con Shank esplosivi e Sacerdoti della macchina. Si divide in copie numerate ed è vulnerabile mentre è diviso.', tip: 'Le guide consigliano super ad area, Parassita e Soffio del Drago. Mitragliatrici pesanti sconsigliate, tranne Signore del Tuono per pulire.' },
      { name: 'Accelerazione', kind: 'Percorso', u: 'i', q: '', face: 'Fulmini Arco dall\'Anomalia colpiscono la stazione: vanno evitati fino all\'ultima area. Atraks carica un colpo che spazza la squadra se resta lì.' },
      { name: 'Atraks-1', kind: 'Boss finale', u: 'd', q: 's', dps: true, face: 'Burattini, cloni del boss, invulnerabili finché hanno lo scudo: il diversivo toglie la loro aura di radiazioni. Colpire il burattino sbagliato avvia la disfatta.', tip: 'Due fasi danni sul ponte, mentre l\'Anomalia colpisce l\'area.' },
    ],
  },
  "Dottrina dilaniata": {
    sources: [['Destinypedia', 'https://www.destinypedia.com/Sundered_Doctrine'], ['The Game Post', 'https://thegamepost.com/destiny-2-sundered-doctrine-dungeon-guide/']],
    list: [
      { name: "Trova la via", kind: 'Percorso', u: 'i', q: '', face: "Un percorso nascosto tra i Soggiogatori, una piattaforma che scende e un raggio di luce che ferisce." },
      { name: "Risolvi l'enigma", kind: 'Meccanica', u: 'i', q: 'o', face: "Un raggio di luce da puntare sulle ruote dei simboli. Un collegamento sbagliato rompe le lenti e fa comparire un Tormentatore." },
      { name: "Il labirinto", kind: 'Percorso', u: 'i', q: '', face: "Massi chiodati che rotolano, poi una porta da far combaciare con i frammenti lasciati dai Precettori." },
      { name: "Apri le serrature", kind: 'Boss', u: 'd', q: '', dps: true, face: "Ogni simbolo bloccato cambia chi arriva: ogri, stregoni o nessuno. Il simbolo della morte apre la fase danni, più lunga se prima ne hai bloccati altri." },
      { name: "Trova la cripta", kind: 'Percorso', u: 'i', q: '', face: "Si sale dentro la carcassa di un verme, tra lenti, ruote e un muro che schiaccia e va colpito." },
      { name: "Kerrev, la Cancellazione", kind: 'Boss finale', u: 'd', q: '', dps: true, face: "Evoca piramidi legate da fili di Telascura: si spezzano con il potenziamento dell'attendente, poi arrivano i Filamenti. Il suo scudo cade solo dopo, e servono tanti danni in poco tempo.", tip: "Le guide consigliano lanciarazzi, fucili a fusione lineare con Divinità, oppure spade." },
    ],
  },
  "Dualità": {
    sources: [['Destinypedia', 'https://www.destinypedia.com/Duality_(dungeon)']],
    list: [
      { name: "La mente", kind: 'Percorso', u: 'i', q: 'o', face: "Le campane spostano tra il mondo della veglia e quello dell'incubo, tra cabal e Psionici cecchini." },
      { name: "Incubo di Gahlran", kind: 'Boss', u: 'd', q: '', dps: true, face: "Nel mondo degli incubi è invulnerabile: gli stendardi dei Portastendardo si portano nella veglia, e lì si colpisce. Il collasso dell'incubo uccide chi resta dentro." },
      { name: "Più a fondo", kind: 'Percorso', u: 'i', q: '', face: "Quattro statue di gladiatori da girare verso la campana: le leve si vedono solo nell'incubo." },
      { name: "Apri la cripta", kind: 'Meccanica', u: 'i', q: 'oe', dps: true, face: "Con due stendardi deposti, un incubo del passato di Calus diventa vulnerabile e va ucciso. Succede altre due volte, tra Colossi e bestie da guerra." },
      { name: "Nella cripta", kind: 'Percorso', u: 'i', q: '', face: "Stanze aperte, uno scivolo e il secondo forziere." },
      { name: "Incubo di Caiatl", kind: 'Boss finale', u: 'd', q: '', dps: true, face: "Quattro stendardi, poi la grande campana apre la fase danni. Caiatl corre verso le campane: stordita lì, dà un potenziamento ai danni. Tre campane in tutto." },
    ],
  },
  "Equilibrio": {
    sources: [['Destinypedia', 'https://www.destinypedia.com/Equilibrium']],
    list: [
      { name: "Le forze dell'Impero Barant", kind: 'Meccanica', u: 'i', q: 'oe', face: "Si gira in sella ai Pike per raccogliere l'ombra; con il potenziamento la granata diventa un impulso dei corrotti che rompe gli scudi degli Apprendisti senza nome. Alla fine arriva un Behemoth." },
      { name: "Harrow", kind: 'Boss', u: 'd', q: '', dps: true, face: "Si attira contro le bobine Arco cariche o nelle fosse per fargli cadere gli scudi. Nell'ultima resistenza scappa.", tip: "La guida consiglia fucili a pompa, fucili a fusione e spade." },
      { name: "Sere", kind: 'Boss finale', u: 'd', q: '', dps: true, face: "La guida non descrive ancora lo scontro: dice solo che c'è una fase danni." },
    ],
  },
  "Fossa dell'Eresia": {
    sources: [['Destinypedia', 'https://www.destinypedia.com/Pit_of_Heresy']],
    list: [
      { name: "Necropoli", kind: 'Meccanica', u: 'i', q: 'oe', face: "Rune da far combaciare sulle torri. I Discepoli della Lama Spezzata si battono con la spada dell'Alveare, ognuno in modo diverso.", tip: "La guida consiglia un fucile automatico o un'arma pesante per gli schiavi, lanciarazzi per gli ogri." },
      { name: "Gallerie della disperazione", kind: 'Percorso', u: 'i', q: '', face: "Tre Paria invincibili di pattuglia. Tre cavalieri lasciano globi Vuoto da portare alle porte." },
      { name: "Camera della sofferenza", kind: 'Meccanica', u: 'i', q: 'oe', face: "Un malus che cresce per tutta la squadra: ogni globo deposto toglie cariche solo a chi lo porta. Qualcuno sta sotto il totem finché il fuoco si spegne.", tip: "La guida consiglia lanciarazzi o un fucile di precisione con Arma vorpal per i cavalieri." },
      { name: "Il salto", kind: 'Percorso', u: 'i', q: '', face: "Un percorso a salti: gli stregoni nelle torri con le rune giuste vanno uccisi." },
      { name: "Zulmak", kind: 'Boss finale', u: 'd', q: '', dps: true, face: "Si uccidono i Discepoli con l'arma giusta e si depongono i globi; dopo il terzo, il pavimento verde attorno al cristallo apre i danni. Quando carica, va lasciato.", tip: "La guida consiglia le spade, come Lamento e Ghigliottina Cadente." },
    ],
  },
  "Il trono infranto": {
    sources: [['Destinypedia', 'https://www.destinypedia.com/The_Shattered_Throne']],
    list: [
      { name: "Erebus", kind: 'Percorso', u: 'i', q: 'oe', face: "Un labirinto di corrotti, passerelle sorvegliate da cecchini e una stanza di schiavi delle ombre senza fine. In fondo c'è Asterion.", tip: "La guida consiglia Jötunn per le passerelle." },
      { name: "Vorgeth", kind: 'Boss', u: 'd', q: '', dps: true, face: "Gli stregoni lasciano globi da portare ai pilastri al centro: tolgono lo scudo di Vorgeth. I potenziamenti durano 45 secondi.", tip: "La guida consiglia un'arma primaria a lunga distanza, come un fucile da ricognizione o un arco, per i nemici." },
      { name: "Dûl Incaru", kind: 'Boss finale', u: 'd', q: 'c', dps: true, face: "Le tre Lame oscure lasciano globi; la purificazione al centro apre 45 secondi di danni. Il cristallo che rende immuni i cavalieri va spezzato.", tip: "La guida consiglia Collisione fulminea o Pistola d'oro con le loro esotiche." },
    ],
  },
  "Morsa della cupidigia": {
    sources: [['Destinypedia', 'https://www.destinypedia.com/Grasp_of_Avarice']],
    list: [
      { name: "Osservatorio", kind: 'Meccanica', u: 'i', q: 'o', face: "Si uccidono alveare e caduti per gli engrammi maledetti: 50 cariche nel cristallo fanno crollare il pavimento." },
      { name: "Passerella arrugginita", kind: 'Percorso', u: 'i', q: '', face: "Leve e piastre a pressione: quelle sbagliate fanno scattare le trappole a punte." },
      { name: "Phry'zhia", kind: 'Boss', u: 'd', q: '', dps: true, face: "40 cariche nel cristallo la rendono vulnerabile. Un ogro al centro spara raggi finché non comincia la fase danni.", tip: "La guida suggerisce il Sorgente di radianza vicino al cristallo." },
      { name: "Corsa in astore", kind: 'Percorso', u: 'i', q: '', face: "Quattro mine da spegnere a tempo, sotto il fuoco dei caduti: se ne manchi una si ricomincia." },
      { name: "Scudo spento", kind: 'Meccanica', u: 'i', q: 'o', face: "Quattro servitori da lanciare contro i nuclei dello scudo, ognuno sbloccato con 20 engrammi maledetti." },
      { name: "Avarokk", kind: 'Boss finale', u: 'd', q: '', dps: true, face: "I due della ciurma vanno uccisi in fretta: fanno molti danni. 60 engrammi nel cristallo aprono i danni, poi lui torna immune e richiama la ciurma." },
    ],
  },
  "Pinnacolo dell'Osservatrice": {
    sources: [['Destinypedia', 'https://www.destinypedia.com/Spire_of_the_Watcher']],
    list: [
      { name: "Riporta l'energia", kind: 'Percorso', u: 'i', q: '', face: "Circuiti Arco da completare con il potenziamento dei Minotauri conduttori." },
      { name: "Comincia l'ascesa", kind: 'Percorso', u: 'i', q: '', face: "Un percorso a salti tra Arpie e Idre." },
      { name: "Sali sul pinnacolo", kind: 'Meccanica', u: 'i', q: 'o', face: "Due circuiti accendono un ascensore gravitazionale; le Idre lasciano Supplicanti." },
      { name: "Akeloo", kind: 'Boss', u: 'd', q: '', dps: true, face: "Quattro circuiti scoprono le barre di combustibile, poi gli occhi vanno abbattuti e il nucleo resta scoperto.", tip: "La guida consiglia fucili a traccia per gli occhi, armi di precisione a lungo raggio o lanciarazzi per il nucleo." },
      { name: "Scendi", kind: 'Meccanica', u: 'i', q: 'o', face: "Circuiti rossi da colpire in fretta, in qualsiasi ordine, poi giù per i condotti." },
      { name: "Persys, Rovina Primordiale", kind: 'Boss finale', u: 'd', q: '', dps: true, face: "Lo spurgo del reattore toglie gli scudi e apre una fase danni breve sul piccolo nucleo. Se sopravvive, ricarica gli scudi." },
    ],
  },
  "Profezia": {
    sources: [['Destinypedia', 'https://www.destinypedia.com/Prophecy']],
    list: [
      { name: "Ingresso", kind: 'Meccanica', u: 'i', q: 'o', face: "Si uccidono le eco dei cavalieri nella luce o nell'ombra, e i frammenti si portano al pilastro giusto entro 30 secondi." },
      { name: "L'eco della Falange", kind: 'Boss', u: 'd', q: '', dps: true, face: "Uno scudo di immunità da togliere ai pilastri, poi 50 secondi di danni, e si ripete." },
      { name: "Terra desolata", kind: 'Percorso', u: 'i', q: '', face: "Tre piaghe da distruggere, con Minotauri corrotti di pattuglia." },
      { name: "L'Esaedro", kind: 'Meccanica', u: 'i', q: 'oe', face: "Frammenti e pilastri in una stanza a cubo; alla fine due eco di centurioni." },
      { name: "Singolarità", kind: 'Percorso', u: 'i', q: '', face: "Una corsa lungo strade che si torcono, tra corrotti." },
      { name: "L'eco del Kell", kind: 'Boss finale', u: 'd', q: 's', dps: true, face: "L'entropia oscura uccide a 10 cariche; i suoi colpi ti mandano dentro. Un campo lo protegge, e a fine fase la stanza si capovolge." },
    ],
  },
  "Rovina della Signora della Guerra": {
    sources: [['Destinypedia', 'https://www.destinypedia.com/Warlord%27s_Ruin']],
    list: [
      { name: "Rathil, Capo Cavaliere Spezzato", kind: 'Boss', u: 'd', q: '', dps: true, face: "Totem da purificare durante il Desiderio imminente e tre Occhi infestati per uscire dalla gabbia: quando la maledizione si ritorce, si apre il danno." },
      { name: "Prigionieri", kind: 'Percorso', u: 'i', q: '', face: "Sei nodi da girare seguendo le tacche sugli scheletri, poi la leva." },
      { name: "Più in profondità", kind: 'Percorso', u: 'i', q: 'o', face: "Labirinto di punte, fosse e un ponte, tra orde di Infami e gli attacchi della Chimera." },
      { name: "Locus del Lamento Dolente", kind: 'Boss', u: 'd', q: 's', dps: true, face: "Il freddo pungente congela a 10 cariche: le torce lo tolgono. Quattro cariche solari sui pilastri aprono i danni." },
      { name: "La vetta", kind: 'Percorso', u: 'i', q: '', face: "Stanze di ghiaccio, una parete e la vetta tra le ossa di un ahamkara." },
      { name: "Vendetta di Hefnd", kind: 'Boss finale', u: 'd', q: '', dps: true, face: "La maledizione dura 15 secondi e si passa ai Bevitori di maledizioni con il corpo a corpo. Danni su più piani; nell'ultima resistenza il potenziamento non scade." },
    ],
  },
  "Spettri del Profondo": {
    sources: [['Destinypedia', 'https://www.destinypedia.com/Ghosts_of_the_Deep']],
    list: [
      { name: "Rituale dell'Alveare", kind: 'Meccanica', u: 'i', q: 'oe', face: "Quattro giri: si raccoglie un frammento di luce e si porta alla runa giusta sulla statua. La statua sbagliata uccide." },
      { name: "Metano profondo", kind: 'Percorso', u: 'i', q: '', face: "Sott'acqua: le bolle d'ossigeno si dividono con la squadra. Gli attacchi di Ecthar svuotano la pressione." },
      { name: "Ecthar, Scudo di Savathûn", kind: 'Boss', u: 'd', q: '', dps: true, face: "Tre frammenti sulle statue, poi un cavaliere lascia la zona che permette di colpire lo scudo di Ecthar." },
      { name: "Šimmumah ur-Nokru", kind: 'Boss finale', u: 'd', q: '', dps: true, face: "Tre frammenti sui resti di Oryx rompono lo scudo. Vorlog risorge e insegue: va attirato sotto i globi per allineare anelli e simboli." },
    ],
  },
  "Cripta di Pietrafonda": {
    sources: [['Destinypedia', 'https://www.destinypedia.com/Deep_Stone_Crypt_(raid)']],
    list: [
      { name: "La bufera", kind: 'Percorso', u: 'i', q: '', face: "Sei rifugi nella tempesta: fuori il congelamento cresce e a 10 cariche uccide. Lampade e mine a ragnatela segnano la strada." },
      { name: "La sicurezza della cripta", kind: 'Meccanica', u: 'i', q: 'oe', dps: true, face: "Stanze di luce e di buio, con potenziamenti che guidano i colpi sui pannelli. Dopo quattro pannelli giusti si colpiscono sei fusibili: quello sbagliato spazza la squadra." },
      { name: "Atraks-1", kind: 'Boss', u: 'd', q: '', dps: true, face: "Otto copie: lo scanner trova quella vera. Dopo sei servitori uccisi comincia la fase danni, poi quattro protocolli di estinzione e l'ultima resistenza.", tip: "La guida consiglia una spada, magari Lamento." },
      { name: "Passeggiata orbitale", kind: 'Percorso', u: 'i', q: '', face: "Un percorso a salti sulla Stella del Mattino, tra Shank, Brig e guardie del Consiglio Oscuro." },
      { name: "La discesa", kind: 'Meccanica', u: 'i', q: 'o', face: "Nuclei nucleari da depositare: le radiazioni uccidono a 10. Il soppressore stordisce Taniks sotto tre droni." },
      { name: "Taniks, l'Abominio", kind: 'Boss finale', u: 'd', q: '', dps: true, face: "Si colpiscono i reattori, che lasciano nuclei: da 2 a 4 aprono i danni, se no esplodono. Tre fasi danni, poi l'ultima resistenza: cinque teletrasporti senza ucciderlo spazzano la squadra." },
    ],
  },
  "Deserto perpetuo": {
    sources: [['Destinypedia', 'https://www.destinypedia.com/The_Desert_Perpetual']],
    list: [
      { name: "Epoptes", kind: 'Boss', u: 'd', q: 's', dps: true, face: "Le Idre con le lenti hanno scudi: si chiamano e si colpiscono gli occhi in coppia, e l'occhio sbagliato spazza la squadra. Tre fasi danni.", tip: "La guida consiglia qualche stregone per curare: fenditure, granate curative, Sorgente di radianza." },
      { name: "Agraios", kind: 'Boss', u: 'd', q: '', dps: true, face: "Crononi da caricare attraverso cinque anelli; chi porta la carica d'allineamento ottiene la bolla che blocca l'eliminazione. Tre deviazioni, poi i danni." },
      { name: "Iatros", kind: 'Boss', u: 'd', q: '', dps: true, face: "Chi sale colpisce i cubi a tempo con il battito: dopo il terzo cubo si apre la fase danni. Se la clessidra si svuota arriva la neomutazione." },
      { name: "Koregos", kind: 'Boss finale', u: 'd', q: 'c', dps: true, face: "Quattro braccia da stordire; la digitalizzazione dura 6 minuti e si ferma riempiendo la clessidra con sei crononi. Un enigma di cubi scopre la testa.", tip: "La guida consiglia di tenere armi pesanti e super da danni per l'ultima resistenza, e un fucile a traccia per segnare le mine." },
    ],
  },
  "Giardino della Salvezza": {
    sources: [['Destinypedia', 'https://www.destinypedia.com/Garden_of_Salvation']],
    list: [
      { name: "Evita la Mente Consacrata", kind: 'Meccanica', u: 'i', q: 'oe', face: "Il boss qui è invulnerabile. I legami aprono le barriere; uno per squadra prende il carico voltaico, a turno, o la squadra muore. Ondate con campioni." },
      { name: "Evoca la Mente Consacrata", kind: 'Meccanica', u: 'i', q: 'oe', face: "I vex nascono con scudi di immunità: si rompono solo con l'illuminazione, 45 secondi, presa legandosi al confluente. Hobgoblin barriera ai relè.", tip: "La guida consiglia mod anti-barriera." },
      { name: "Mente Consacrata", kind: 'Boss', u: 'd', q: '', dps: true, face: "Oltre 30 frammenti dai minotauri, poi i sei occhi: si apre la fase danni. Chi è trattenuto chiama il cerchio interno o esterno, e se sbaglia muore." },
      { name: "Mente Santificata", kind: 'Boss finale', u: 'd', q: '', dps: true, face: "Si spara alla spalla o al ginocchio per il portale, si raccolgono 15 frammenti, poi una catena di legami del colore opposto apre i danni. I ciclopi sui pilastri vanno uccisi subito." },
    ],
  },
  "La caduta di un Re": {
    sources: [['Destinypedia', 'https://www.destinypedia.com/King%27s_Fall']],
    list: [
      { name: "Sala delle anime", kind: 'Percorso', u: 'i', q: 'o', face: "Una reliquia da portare tra i portatori e i tiratori, cancelli con scudi e sei statue." },
      { name: "Il crocevia", kind: 'Percorso', u: 'i', q: '', face: "Un percorso a salti su navi che oscillano; piastre da tenere insieme per la porta." },
      { name: "Basilica", kind: 'Meccanica', u: 'i', q: 'oe', face: "Il marchio passa da un giocatore all'altro e le cariche si depongono sulla piastra. Ogri inarrestabili a intervalli.", tip: "La guida consiglia armi o mod contro gli inarrestabili." },
      { name: "Sacerdote di Guerra", kind: 'Boss', u: 'd', q: '', dps: true, face: "Una sequenza di glifi su tre piastre, poi ci si ripara dietro il monolito dallo sguardo. Solo il marchio dell'iniziato permette i danni.", tip: "La guida dice che Black Spindle (nome inglese) sarebbe molto utile." },
      { name: "Golgoroth", kind: 'Boss', u: 'd', q: '', dps: true, face: "Prima un labirinto. Lo sguardo del boss va preso a turno; le pozze di luce si aprono una dopo l'altra e lì si fanno i danni." },
      { name: "Il transetto", kind: 'Percorso', u: 'i', q: '', face: "Un percorso a salti con pilastri che spingono giù e tre piastre." },
      { name: "Le Figlie", kind: 'Boss', u: 'd', q: '', dps: true, face: "Le due Figlie di Oryx vanno uccise nella stessa fase danni." },
      { name: "Oryx", kind: 'Boss finale', u: 'd', q: '', dps: true, face: "Il Re dei Corrotti, con ogri e cavalieri divoraluce. Fase danni sì; la guida non dà altro di verificato." },
    ],
  },
  "La fine di Crota": {
    sources: [['Destinypedia', 'https://www.destinypedia.com/Crota%27s_End']],
    list: [
      { name: "Entra nell'abisso", kind: 'Percorso', u: 'i', q: 'o', face: "Il peso dell'oscurità cresce lontano dalle lampade; il calice della luce si passa per costruire il ponte." },
      { name: "Il ponte", kind: 'Meccanica', u: 'i', q: 'oe', face: "Serve la spada di un portaspada, che dura 45 secondi, per attraversare. Totem dell'annientamento sotto le piastre." },
      { name: "Ir Yût, la Cantamorte", kind: 'Boss', u: 'd', q: '', dps: true, face: "Gli illuminati uccidono gli stregoni oltre le barriere verdi; le stregone di Ir Yût le danno lo scudo. Poi le fasi danni.", tip: "La guida cita Ammazzadraghi per vedere attraverso." },
      { name: "Crota, Figlio di Oryx", kind: 'Boss finale', u: 'd', q: '', dps: true, face: "Il timer dell'Oltreanima spazza la squadra. Gli scudi di Crota cadono prima, poi solo la spada lo ferisce.", tip: "La guida consiglia il Cannone a Trazione prima del colpo di spada." },
    ],
  },
  "La radice degli incubi": {
    sources: [['Destinypedia', 'https://www.destinypedia.com/Root_of_Nightmares']],
    list: [
      { name: "Cataclisma", kind: 'Meccanica', u: 'i', q: 'oe', face: "Semi di luce da collegare con un corridore; il Tormentatore va ucciso per allungare il timer. Colosso barriera." },
      { name: "Scissione", kind: 'Meccanica', u: 'i', q: 'oe', face: "Catene di semi di luce e oscurità, lanciatori oltre il baratro e zone di rifugio. Colosso barriera.", tip: "La guida consiglia abilità o armi anti-barriera." },
      { name: "Macrocosmo", kind: 'Boss', u: 'd', q: '', dps: true, face: "Zo'aurc: si allineano i pianeti, poi i danni sulle piastre giuste con la luce o l'oscurità. Centurioni con scudi solari. Due fasi danni, la seconda senza sosta." },
      { name: "Nezarec", kind: 'Boss finale', u: 'd', q: '', dps: true, face: "Si collegano le catene di luce e di oscurità per aprirlo. I suoi impulsi vanno affrontati con il rifugio del colore giusto." },
    ],
  },
  "Orlo della Salvezza": {
    sources: [['Destinypedia', 'https://www.destinypedia.com/Salvation%27s_Edge']],
    list: [
      { name: "Substrato", kind: 'Meccanica', u: 'i', q: 'oe', face: "Cariche da far rimbalzare tra le piastre e risonanza da depositare per allungare il timer; massimo 3 a testa. Minotauri sovraccarichi." },
      { name: "L'Araldo", kind: 'Boss', u: 'd', q: '', dps: true, face: "Si distruggono le piaghe e si spara alla testa luminosa per il favore rubato. I conduttori chiedono la risonanza giusta. L'ultima resistenza dà 30 secondi." },
      { name: "Il deposito", kind: 'Meccanica', u: 'i', q: 'oe', face: "Si aggiunge la risonanza dell'esaedro e i circuiti cambiano in tre stanze. Incendior inarrestabile." },
      { name: "Verità", kind: 'Meccanica', u: 'i', q: 'oe', face: "La squadra si divide dentro e fuori e deve far combaciare le forme con le statue. Ogri inarrestabili.", tip: "La guida consiglia armi contro gli inarrestabili." },
      { name: "Il Testimone", kind: 'Boss finale', u: 'd', q: 'c', dps: true, face: "Sei glifi sul suo corpo, e li rompe solo chi ha il potenziamento giusto: si sta nell'attacco di un braccio, si spara al bracciale, si prende la risonanza che il bracciale chiede e si spara di nuovo. Durante la sua prova si formano le figure con i nodi: la figura sbagliata spazza la squadra. Rotti i sei glifi, si fanno i danni sulla piattaforma schivando i suoi colpi, e si salta giù prima del colpo finale. Nell'ultima resistenza serve circa un sesto della sua salute.", tip: "Ogni glifo rotto fa comparire un Soggiogatore: la guida consiglia di romperne tre insieme.", src: ["Shacknews (giugno 2024)","https://shacknews.com/article/140025/salvations-edge-raid-guide-destiny-2"] },
    ],
  },
  "Promessa del Discepolo": {
    sources: [['Destinypedia', 'https://www.destinypedia.com/Vow_of_the_Disciple']],
    list: [
      { name: "Ingresso", kind: 'Percorso', u: 'i', q: '', face: "Un breve tratto in astore; uccisa la proiezione di Savathûn i nemici spariscono." },
      { name: "La palude", kind: 'Percorso', u: 'i', q: 'o', face: "Un carico da scortare: si muove con i frammenti d'oscurità. Finché i portatori di conoscenza vivono, l'oscurità cresce e a 10 uccide." },
      { name: "Acquisizione", kind: 'Meccanica', u: 'i', q: 'oe', face: "Tre obelischi da difendere: per ognuno si riconoscono e si colpiscono tre simboli in poco tempo. Abomini inarrestabili." },
      { name: "Il Custode", kind: 'Boss', u: 'd', q: '', dps: true, face: "Piastre su tre piani: una squadra lo stordisce colpendo prima il volto, poi il punto debole. Poi l'ultima resistenza." },
      { name: "Il salto", kind: 'Percorso', u: 'i', q: '', face: "Leve dell'oscurità allungano e ritirano le piattaforme." },
      { name: "Esposizione", kind: 'Meccanica', u: 'i', q: 'oe', face: "Il timer si azzera portando le reliquie: il frammento risonante, l'Egida e l'essenza corrotta. Hobgoblin corrotti sovraccarichi." },
      { name: "Rhulk", kind: 'Boss finale', u: 'd', q: 'c', dps: true, face: "Si spara al cristallo e alla glaive per un potenziamento che, dentro il suo colpo d'oscurità, si trasforma ed è da depositare all'obelisco col simbolo giusto. Nell'arena: quattro depositi lo fanno barcollare e aprono la fase danni. Dopo tre tentativi si infuria. Nell'ultima resistenza l'oscurità si accumula e uccide a 10 cariche.", tip: "La guida consiglia Divinità su un giocatore e Simulatore Dormiente o fucili a fusione lineare sugli altri (o Grande Ouverture), e di tenere Collisione fulminea, Bomba nova o Pistola d'oro per l'ultima resistenza.", src: ["Shacknews (marzo 2022)","https://shacknews.com/article/129163/vow-of-the-disciple-raid-guide-destiny-2"] },
    ],
  },
  "Ultimo desiderio": {
    sources: [['Destinypedia', 'https://www.destinypedia.com/Last_Wish']],
    list: [
      { name: "Kalli", kind: 'Boss', u: 'd', q: '', dps: true, face: "Si purificano le piastre giuste; i cavalieri aprono le porte prima della sua disfatta. Testa piccola.", tip: "La guida consiglia armi che non dipendono dai colpi critici, salvo usare Divinità." },
      { name: "Shuro Chi", kind: 'Boss', u: 'd', q: '', dps: true, face: "Un canto a tempo su ogni piano; l'essenza degli occhi di Riven dà la super che annulla l'annientamento. Cristalli e barre di salute prima dei danni.", tip: "La guida consiglia Alba nascente e Martello di Sol per i nemici, spade per il boss." },
      { name: "Morgeth, il Custode del Pinnacolo", kind: 'Boss', u: 'd', q: '', dps: true, face: "Si raccoglie la forza dei corrotti, al massimo due a testa, prima dei danni. Il malus d'ombra e la disfatta crescono del 10% per volta.", tip: "La guida dice che il Sorgente di radianza aiuta contro i dardi." },
      { name: "La cripta", kind: 'Meccanica', u: 'i', q: 'oe', face: "Tre piastre chiamate dai simboli della penombra, con 3 minuti per ogni fase. Cavalieri potenti di Riven.", tip: "La guida cita il Cannone a Trazione per fare prima." },
      { name: "Riven dalle Mille Voci", kind: 'Boss finale', u: 'd', q: '', dps: true, face: "Una squadra la stordisce e spara agli occhi chiamati dall'altra; l'oscurità strisciante uccide a 10. Alla fine si colpisce dentro la gola." },
    ],
  },
  "Volta di Vetro": {
    sources: [['Destinypedia', 'https://www.destinypedia.com/Vault_of_Glass_(raid)']],
    list: [
      { name: "Rovine", kind: 'Meccanica', u: 'i', q: 'oe', face: "Tre piastre da tenere attive per 5 minuti tra goblin, hobgoblin e un ciclope." },
      { name: "Il pozzo del Templare", kind: 'Meccanica', u: 'i', q: 'oe', face: "Si difendono i confluenti, poi gli oracoli vanno uccisi nell'ordine giusto: se no tutti vengono segnati." },
      { name: "Il Templare", kind: 'Boss', u: 'd', q: '', dps: true, face: "La reliquia apre i danni quando cade lo scudo e va raccolta entro 5 secondi. Oracoli a ondate.", tip: "La guida consiglia un'arma solare non esplosiva per la bolla rossa, niente lanciarazzi." },
      { name: "Il labirinto delle Gorgoni", kind: 'Percorso', u: 'i', q: '', face: "Non farsi vedere dalle Gorgoni: chi viene visto muore in 5 secondi.", tip: "Per ucciderle, la guida consiglia lanciarazzi, granate termite e le super." },
      { name: "Il salto", kind: 'Percorso', u: 'i', q: '', face: "Un percorso a salti.", tip: "La guida consiglia super che si muovono, come i Pugni della distruzione." },
      { name: "Il trono di vetro", kind: 'Meccanica', u: 'i', q: 'oe', face: "Idre guardiane e portali per recuperare la reliquia; il pretoriano con lo scudo si uccide con la reliquia. Minotauri sovraccarichi." },
      { name: "Atheon", kind: 'Boss finale', u: 'd', q: 'c', dps: true, face: "Tre giocatori vengono teletrasportati e prendono la reliquia; chi resta fuori chiama l'ordine degli oracoli e apre il portale giusto. Nove oracoli nell'ordine giusto, se no la squadra muore. Poi un potenziamento di 30 secondi permette i danni: si fanno i danni dalle scale, si libera chi viene trattenuto, e la reliquia non resta a terra più di 10 secondi. Non ha un'ultima resistenza.", tip: "La guida consiglia super come Collisione fulminea, Sbarramento affilato e Bomba nova, e Sorgente di radianza o Guardia dell'alba per proteggersi. Xenofagia uccide un oracolo con un colpo.", src: ["Shacknews (ottobre 2021)","https://shacknews.com/article/124508/vault-of-glass-raid-guide-destiny-2"] },
    ],
  },
};
ENC['Deserto perpetuo (modalità epica)'] = ENC['Deserto perpetuo'];
export const encountersOf = (name) => ENC[name] || null;
const USE_GLYPH = { i: '⌖', d: '☄', g: '✺', p: '✠' };
const THREAT_EL = { v: 'vuoto', l: 'solare', a: 'arco', g: 'stasi', t: 'telascura' };
export function activitySheet(s, { esc, picking, enc = -1 }) {
  const P = parts(s), a = P.act, pl = s.plan || { uses: [], needs: [], threats: [] }, cap = (t) => t ? t[0].toUpperCase() + t.slice(1) : t;
  const threats = [...[...P.need].map(c => ({ ok: !P.missing.includes(c), icon: P.m.champs?.[c], name: cap(CHAMP[c][1]), how: P.missing.includes(c) ? 'Nessuna arma li ferma' : 'Fermati dalle tue armi' })),
    ...P.shields.map(x => ({ ok: x.state !== 'miss', half: x.state === 'sub', icon: P.m.elements?.[x.e], name: `Scudi ${x.e}`, how: x.state === 'ok' ? `Li rompe ${x.by.join(', ')}` : x.state === 'sub' ? 'Solo con le abilità' : 'Nessuna arma di questo elemento' }))];
  const covered = threats.filter(t => t.ok && !t.half).length;
  const hero = a ? `<section class="gx-act-hero"${a.image ? ` style="--pic:url('${esc(a.image)}')"` : ''}>
      <small>${esc(a.type === 'Segrete' ? 'Segreta' : a.type === 'Incursioni' ? 'Incursione' : a.type || 'Attività')}</small><h3>${esc(a.name)}</h3>
      ${a.levels?.length > 1 ? `<nav class="gx-act-lv" aria-label="Difficoltà">${a.levels.map(l => `<button type="button" class="${l.hash === a.hash ? 'cur' : ''}" data-act-pick="${l.hash}" aria-pressed="${l.hash === a.hash}">${esc(l.label)}</button>`).join('')}</nav>` : `<em class="gx-act-one">${esc(a.label)}</em>`}
      <div class="gx-act-threats"><b>Minacce ${threats.length ? `<small>${covered} su ${threats.length} coperte</small>` : ''}</b>
        ${threats.length ? `<ul>${threats.map(t => `<li class="${t.ok ? (t.half ? 'half' : 'ok') : 'no'}">${ic(esc, t.icon)}<span><b>${esc(t.name)}</b><small>${esc(t.how)}</small></span><i>${t.ok ? (t.half ? '!' : '✓') : '✕'}</i></li>`).join('')}</ul>` : '<p>Per questa difficoltà Bungie non dichiara né campioni né scudi.</p>'}</div>
      <span class="gx-act-acts"><button type="button" data-act-open>${picking ? 'Chiudi' : 'Cambia attività'}</button><button type="button" data-act-pick="">Nessuna in particolare</button></span></section>`
    : `<section class="gx-act-hero empty"><small>Attività</small><h3>Dove la porti?</h3><p>Scegli una segreta o un'incursione: campioni e scudi entrano nel controllo della build.</p>
      <span class="gx-act-acts"><button type="button" class="cta" data-act-open>${picking ? 'Chiudi' : 'Scegli l\'attività'}</button></span></section>`;
  const E = a && ENC[a.name], cur = E && E.list[enc];
  const kept = (() => { try { return JSON.parse(localStorage.getItem('bg-builds')) || []; } catch { return []; } })().filter(b => E && b.enc?.startsWith(a.name + '#'));
  const keptOf = (i) => kept.find(b => b.enc === `${a.name}#${i}`), using = (i) => keptOf(i)?.q === s.query;
  const keep = (i, x) => { const k = keptOf(i), of = `data-enc-of="${esc(a.name)}" data-enc-i="${i}" data-enc-name="${esc(x.name)}"`;
    return `<div class="gx-enc-keep ${k ? 'has' : ''} ${using(i) ? 'using' : ''}"><b>La build di questo incontro</b>${!k ? `<p>Nessuna build salvata per ${esc(x.name)}: prepara quella che vuoi e salvala qui, poi ci torni con un tocco.</p><span><button type="button" data-enc-save ${of}>Salva la build attuale per ${esc(x.name)}</button></span>`
      : using(i) ? `<p>✓ Stai usando la build salvata per ${esc(x.name)}.</p><span><button type="button" class="ghost" data-enc-drop ${of}>Toglila</button></span>`
      : `<p>Salvata ${new Date(k.at).toLocaleDateString('it-IT', { day: 'numeric', month: 'long' })}${k.info ? ` · ${esc(k.info)}` : ''}.</p><span><button type="button" class="cta" data-enc-load="${esc(k.q)}">Passa a questa build</button><button type="button" data-enc-save ${of}>Sostituisci con quella attuale</button><button type="button" class="ghost" data-enc-drop ${of}>Toglila</button></span>`}</div>`; };
  const same = (x) => pl.u === x.u && [...x.q].sort().join('') === [...pl.q].sort().join('');
  const encs = !E || picking ? '' : `<section class="gx-enc"><h4 class="gx-act-h">Incontri <small>dalle guide della community</small></h4>
    <ol class="gx-enc-track" style="--n:${E.list.length}">${E.list.map((x, i) => `<li><button type="button" class="${i === enc ? 'on' : ''} ${/boss/i.test(x.kind) ? 'boss' : ''} ${same(x) ? 'set' : ''} ${keptOf(i) ? 'kept' : ''} ${using(i) ? 'using' : ''}" data-enc="${i}" data-enc-of="${esc(a.name)}" aria-pressed="${i === enc}"><i>${/boss/i.test(x.kind) ? '☠' : i + 1}</i><b>${esc(x.name)}</b><small>${esc(x.kind)}</small>${keptOf(i) ? `<em class="gx-enc-tag">${using(i) ? 'in uso' : 'build salvata'}</em>` : ''}</button></li>`).join('')}</ol>
    ${cur ? `<article class="gx-enc-card ${/boss/i.test(cur.kind) ? 'boss' : ''}"><small>${esc(cur.kind)}${cur.dps ? ' · fase danni' : ''}</small><h5>${esc(cur.name)}</h5><p>${esc(cur.face)}</p>${cur.tip ? `<p class="tip">${esc(cur.tip)}</p>` : ''}${cur.src ? `<p class="src">Da <a href="${cur.src[1]}" target="_blank" rel="noopener">${esc(cur.src[0])}</a>: Destinypedia non arriva fin qui. I consigli sulle armi sono del periodo della guida.</p>` : ''}
      <span class="gx-enc-go">${same(cur) ? '<em>✓ La build è pronta per questo incontro</em>' : `<button type="button" class="cta" data-enc-plan="${cur.u}:${cur.q}">Prepara la build per questo incontro</button><em>${esc(pl.uses.find(u => u.k === cur.u)?.label || '')}${cur.q ? ' · ' + [...cur.q].map(k => NEEDS[k] || '').filter(Boolean).join(', ') : ''}</em>`}</span>${keep(enc, cur)}</article>`
      : '<p class="gx-sh-note">Scegli un incontro: la scheda dice cosa ti aspetta e prepara ruolo ed esigenze.</p>'}
    <p class="gx-enc-src">Campioni e scudi il gioco li dichiara per l'intera attività; dove le guide li nominano, sono nel testo dell'incontro. I nomi delle fasi sono tradotti dalle guide, quelli dei boss vengono dal gioco. Fonti: ${E.sources.map(([t, u]) => `<a href="${u}" target="_blank" rel="noopener">${esc(t)}</a>`).join(', ')}.</p></section>`;
  const pick = !picking ? '' : !ACTS ? '<p class="gx-pk-none">Carico le attività…</p>' : !ACTS.length ? '<p class="gx-pk-none">L\'elenco delle attività non arriva dal server.</p>'
    : ACTS.map(g => `<section class="gx-arm-shelf"><h4>${esc(g.type)}<small>${g.list.length}</small></h4><div class="gx-act-grid">${g.list.map(x => `<button type="button" class="gx-act-tile ${a && x.name === a.name ? 'on' : ''}" data-act-pick="${x.hash}" style="--pic:url('https://www.bungie.net${esc(x.image)}')"><b>${esc(x.name)}</b></button>`).join('')}</div></section>`).join('');
  const role = `<h4 class="gx-act-h">Il tuo ruolo</h4><div class="gx-act-roles">${pl.uses.map(u => `<button type="button" class="${pl.u === u.k ? 'on' : ''}" data-plan="use:${u.k}" aria-pressed="${pl.u === u.k}"><i aria-hidden="true">${USE_GLYPH[u.k] || '◆'}</i><b>${esc(u.label)}</b><small>${esc(u.hint)}</small></button>`).join('')}</div>`;
  const needs = pl.u ? `<h4 class="gx-act-h">Cosa ti aspetta</h4><div class="gx-act-tags">${pl.needs.map(n => `<button type="button" class="${pl.q.includes(n.k) ? 'on' : ''}" data-plan="need:${n.k}" aria-pressed="${pl.q.includes(n.k)}">${esc(n.label)}</button>`).join('')}</div>
    <h4 class="gx-act-h">Da cosa ti difendi</h4><div class="gx-act-tags el">${pl.threats.map(t => `<button type="button" class="${pl.v.includes(t.k) ? 'on' : ''}" data-plan="threat:${t.k}" aria-pressed="${pl.v.includes(t.k)}">${THREAT_EL[t.k] ? ic(esc, P.m.elements?.[THREAT_EL[t.k]]) : `<i>${t.k === 'f' ? '⌁' : '✊'}</i>`}${esc(t.label)}</button>`).join('')}</div>
    ${pl.pair ? `<button type="button" class="gx-act-pair" data-plan="pair">${pl.pair === 'd' ? 'Prepara anche la versione per l\'incontro' : 'Prepara anche la versione per i danni al boss'}</button>` : ''}` : '<p class="gx-sh-note">Scegli il tuo ruolo: da lì vengono le richieste e i consigli.</p>';
  return `<section class="gx-arm gx-actsheet">${hero}${encs}${pick}${role}${needs}<button type="button" class="gx-arm-all" data-arm-all>Come ragiona il builder</button></section>`;
}

// ---------- la scheda del personaggio (nel cassetto "Statistiche") ----------
// Come in un gioco di ruolo: sei attributi in ordine di importanza, ognuno con il valore, una barra a tacche che dice da dove vengono i punti
// (armatura, capolavoro, mod da +10, frammenti) e la tacca dell'obiettivo; − e + spostano l'obiettivo di 10. Il resto (massimi, set, ricerca) sotto un pulsante.
const STAT_GLYPH = ['✜', '✚', '◈', '✺', '✦', '✠'];
// Descrizione e icona di ogni attributo, dalla definizione del gioco (in italiano): lette una volta, poi le icone prendono il posto dei simboli.
const STAT_HASH = ['2996146975', '392767087', '1943323491', '1735777505', '144602215', '4244567218'], STAT_DEFS = [];
Promise.all(STAT_HASH.map((h, i) => fetch(`/api/def/DestinyStatDefinition/${h}`).then(r => r.json()).then(d => { const p = d?.def?.displayProperties || {};
  STAT_DEFS[i] = { desc: p.description || '', icon: p.icon ? `https://www.bungie.net${p.icon}` : '' }; }).catch(() => {})))
  .then(() => document.querySelectorAll('.gx-at-glyph[data-st]').forEach(g => { const d = STAT_DEFS[g.dataset.st]; if (d?.icon) g.innerHTML = `<img src="${d.icon}" alt="">`; }));
const STAT_ROLE = ['Danni e ricarica delle armi', 'Scudi e recupero della salute', 'Ricarica dell\'abilità di classe', 'Ricarica e danni delle granate', 'Ricarica e danni della super', 'Ricarica e danni del corpo a corpo'];
export function statSheet(s, { esc }) {
  const R = realOf(s), order = s.order || [0, 1, 2, 3, 4, 5], t = s.targets.map(v => v || 0), want = t.reduce((a, v) => a + v, 0);
  const val = (i) => R ? R.total[i] : Math.max(0, s.bonus[i] || 0), have = order.reduce((a, i) => a + val(i), 0);
  const reached = order.filter(i => !s.ignored?.has(i) && t[i] && val(i) >= t[i]).length, asked = order.filter(i => !s.ignored?.has(i) && t[i]).length;
  const cells = (i) => { const arm = R ? R.armor[i] - (R.grown ? R.grow[i] || 0 : 0) : 0, grow = R && R.grown ? R.grow[i] || 0 : 0, mod = R ? R.mods[i] || 0 : 0, frag = s.bonus[i] || 0;
    const cuts = [['arm', arm], ['grow', grow], ['mod', mod], ['frag', Math.max(0, frag)]]; let out = '';
    for (let k = 0; k < 20; k++) { const mid = k * 10 + 5; let acc = 0, kind = '';
      for (const [c, n] of cuts) { if (mid < acc + n) { kind = c; break; } acc += n; }
      const tot = val(i); if (!kind && frag < 0 && mid < tot - frag && mid >= tot) kind = 'loss';
      if (kind && mid >= tot && kind !== 'loss') kind = frag < 0 ? 'loss' : kind;
      out += `<i class="${kind} ${k === 9 ? 'brk' : ''}"></i>`; }
    return out; };
  const row = (i, n) => { const v = val(i), off = s.ignored?.has(i), miss = !off && t[i] > v ? t[i] - v : 0, mx = s.maxes?.[i] ?? 200;
    return `<li class="gx-at ${off ? 'off' : ''} ${miss ? 'short' : t[i] ? 'ok' : ''}" data-tip="stat:${i}">
      <span class="gx-at-rank"><button type="button" data-st-move="${n}:-1" ${n ? '' : 'disabled'} aria-label="Più importante">▲</button><b>${n + 1}</b><button type="button" data-st-move="${n}:1" ${n < 5 ? '' : 'disabled'} aria-label="Meno importante">▼</button></span>
      <span class="gx-at-glyph" data-st="${i}" aria-hidden="true">${STAT_DEFS[i]?.icon ? `<img src="${STAT_DEFS[i].icon}" alt="">` : STAT_GLYPH[i]}</span>
      <span class="gx-at-name"><b>${esc(s.statNames[i])}<i class="gx-at-tier ${v >= 100 ? 'up' : ''}" title="${v >= 100 ? 'Secondo livello attivo' : `Secondo livello da 100: mancano ${100 - v}`}">${v >= 100 ? 'II' : 'I'}</i></b><small>${STAT_ROLE[i]}</small></span>
      <span class="gx-at-val"><b>${v}</b><small>${off ? 'ignorata' : t[i] ? (miss ? `mancano ${miss}` : `✓ obiettivo ${t[i]}`) : 'nessun obiettivo'}</small></span>
      <span class="gx-at-bar"><span class="gx-at-cells">${cells(i)}</span>${t[i] ? `<s style="left:${t[i] / 2}%" title="Obiettivo ${t[i]}"><em>${t[i]}</em></s>` : ''}${mx < 200 ? `<s class="max" style="left:${mx / 2}%" title="Massimo ${mx}"></s>` : ''}</span>
      <span class="gx-at-step"><button type="button" data-st-step="${i}:-10" ${t[i] ? '' : 'disabled'} aria-label="Obiettivo ${esc(s.statNames[i])} meno 10">−</button><button type="button" data-st-step="${i}:10" ${t[i] >= mx ? 'disabled' : ''} aria-label="Obiettivo ${esc(s.statNames[i])} più 10">+</button>
        <button type="button" class="gx-at-eye ${off ? 'on' : ''}" data-st-ignore="${i}" title="${off ? 'Torna a considerarla' : 'Ignorala nella ricerca delle armature'}" aria-pressed="${!!off}"><svg viewBox='0 0 24 24' width='15' height='15' aria-hidden='true'><path d='M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z' fill='none' stroke='currentColor' stroke-width='2'/><circle cx='12' cy='12' r='3' fill='currentColor'/>${off ? "<path d='M4 4l16 16' stroke='currentColor' stroke-width='2'/>" : ''}</svg></button></span></li>`; };
  const pct = want ? Math.min(100, Math.round(have / want * 100)) : 0;
  return `<section class="gx-arm gx-sheet">
    <header class="gx-sh-head"><span class="gx-sh-ring" style="--p:${pct}"><b>${have}</b><small>su ${want || '–'}</small></span>
      <span class="gx-sh-t"><small>${esc(s.clsName)}${s.sub ? ` · ${esc(s.sub.name)}` : ''}</small><b>Scheda del Guardiano</b>
        <em>${asked ? `${reached} di ${asked} obiettivi raggiunti` : 'Nessun obiettivo: usa + per distribuire i punti'}${R ? ` · ${R.pieces} pezzi su 5` : ' · nessuna armatura scelta'}</em></span></header>
    <ul class="gx-sh-legend"><li class="arm">Armatura</li><li class="grow">Capolavoro</li><li class="mod">Mod +10</li><li class="frag">Frammenti</li><li class="loss">Tolti dai frammenti</li><li class="tgt">Obiettivo</li></ul>
    <ol class="gx-sh-list">${order.map(row).join('')}</ol>
    <p class="gx-sh-note">L'ordine conta: quando non si arriva a tutto, la ricerca delle armature cura prima gli attributi in alto. Ogni attributo ha due livelli: da 0 a 100 e, oltre, un secondo livello di effetto (II). Passa su un attributo per leggere cosa fa.</p>
    ${setGoals(s, esc)}
    ${s.profile ? '<button type="button" class="gx-sh-cta" data-st-opt>Trova le armature tra le tue che ci arrivano</button>' : ''}
    <button type="button" class="gx-arm-all" data-arm-all>Massimi, bonus dei set e ricerca avanzata</button></section>`;
}

// Il set è un traguardo come le statistiche: anche se i pezzi ancora non ci sono, il sito li aspetta.
const setGoals = (s, esc) => { const L = s.setPick; if (!L) return '';
  const btn = (x, k) => { const on = x.want === k.n; return `<button type="button" class="${on ? 'on' : ''}" data-set-goal="${x.h}:${on ? 0 : k.n}" aria-pressed="${on}"><b>${k.n} pezzi · ${esc(k.name)}</b><small>${esc(k.description)}</small></button>`; };
  return `<section class="gx-sg"><h3>Obiettivo: set di armatura</h3>
    <p>Un'esotica occupa un posto, quindi si arriva a un bonus da 4 oppure a due da 2.</p>
    ${L.near.map(x => `<div class="gx-sg-set ${x.want ? 'on' : ''}"><h4>${esc(x.name)}<em>${x.n}${x.want ? ` su ${x.want}` : ''} addosso</em></h4>${x.why ? `<p>${esc(x.why)}</p>` : ''}<div>${x.perks.map(k => btn(x, k)).join('')}</div></div>`).join('')}
    <label>Un altro set <select data-set-goal-pick><option value="">Scegli…</option>${L.rest.map(x => x.perks.map(k => `<option value="${x.h}:${k.n}">${esc(x.name)} · ${k.n} pezzi · ${esc(k.name)}</option>`).join('')).join('')}</select></label></section>`; };

// Da dove vengono i punti: capolavoro e mod da +10, e quanti posti restano per altre mod.
const totalParts = (R, s, esc) => { const g = R.grow.reduce((a, v) => a + v, 0), sum = (l) => l.reduce((a, v) => a + v, 0), names = R.mods.map((v, i) => v ? `${s.statNames[i]} +${v}` : '').filter(Boolean);
  return `<p>Mod da +10: ${R.modCount ? `<b class="pos">${esc(names.join(', '))}</b>` : 'nessuna scelta'}${R.room ? ` · c'è posto per altre ${R.room}` : ''}.</p>
    <p>${R.grown ? `Capolavoro già contato: <b>+${g}</b>.` : g ? `Al capolavoro le armature danno altri <b>${g}</b> punti: totale <b>${sum(R.full)}</b>.` : 'Armature già al capolavoro.'}</p>
    ${R.room || !R.modCount ? '<p>Clic per sceglierle: l\'ottimizzatore mette le mod da +10 dove servono.</p>' : ''}`; };

// ---------- schede al passaggio, come i riquadri del gioco ----------
export function gameTips(root, summary, esc) {
  const card = document.createElement('div');
  card.className = 'gx-tip'; card.hidden = true; card.setAttribute('role', 'tooltip');
  document.body.append(card);
  const para = (t) => esc(t || '').split(/\n{2,}/).map(x => `<p>${x.replace(/\n/g, '<br>')}</p>`).join('');
  const make = (key) => {
    const s = summary(), P = parts(s), [k, a, b] = key.split(':');
    if (k.startsWith('subsw:')) { const o = (s.subs || []).find(x => x.id === k.slice(6)); if (o) return { tone: 'el', title: o.name, kind: `Sottoclasse - ${s.clsName}`, body: '<p>Clic per equipaggiarla: resta il resto della build.</p>' }; }
    if (k === 'sub' && s.sub) return { tone: 'el', title: s.sub.name, kind: `Sottoclasse - ${s.clsName}`, body: para(P.m.sub?.desc) + `<ul class="gx-tip-icons">${P.picks.map(p => `<li>${ic(esc, p.icon)}</li>`).join('')}</ul>` };
    if (k === 'pick') { const p = P.picks[Number(a)]; return p && { tone: 'el', title: p.name, kind: p.type, img: p.icon, body: para(p.desc) }; }
    if (k === 'x' && s.x) return { tone: 'ex', title: s.x.name, kind: [P.m.x?.type || 'Armatura', 'Esotica', lvText(P.armor(s.x.slot))].filter(Boolean).join(' · '), img: s.x.icon, body: para(P.m.x?.desc) };
    if (k === 'w' && s.w) return { tone: 'ex', title: s.w.name, kind: [P.m.w?.type || 'Arma', 'Esotica', gunText(P.m.w || {}), lvText(s.w)].filter(Boolean).join(' · '), img: s.w.icon, body: para(P.m.w?.desc) };
    if (k === 'gun') { const g = P.weapon(a); if (g.ex) return make('w'); return g.name && { tone: 'leg', title: g.name, kind: `${g.type || ''} · ${WEAPON[a]}${gunText(g) ? ` · ${gunText(g)}` : ''}${lvText(g) ? ` · ${lvText(g)}` : ''}`, img: g.icon,
      body: `${g.frame ? `<h4>${esc(g.frame)}</h4>` : ''}<ul class="gx-tip-perks">${(g.perks || []).map(p => `<li>${ic(esc, p.icon)}<span><b>${esc(p.name)}</b><small>${esc((p.desc || '').split('\n')[0])}</small></span></li>`).join('')}</ul>` }; }
    if (k === 'armor') { const r = P.armor(a); if (!r.name) return null; if (r.ex) return { ...make('x'), mods: r.mods };
      return { tone: 'leg', title: r.name, kind: [ARMOR[a], lvText(r)].filter(Boolean).join(' · '), img: r.icon, mods: r.mods, body: r.power ? `<p>${r.tune === 2 ? 'Si può calibrare: +5 a una statistica, −5 a un\'altra.' : r.tune ? 'Solo calibrazione bilanciata: per scegliere la statistica serve il grado 5.' : 'Non si può calibrare: serve il grado 5.'}</p>` : '' }; }
    if (k === 'set') { const b = setList(s).find(x => x.h === a); return b && { tone: 'teal', title: b.name, kind: `Set · ${b.n} ${b.n === 1 ? 'pezzo' : 'pezzi'} addosso`, body: b.perks.map(p => `<h4>${p.n} pezzi <span>${b.n >= p.n ? 'acceso' : `ne mancano ${p.n - b.n}`}</span></h4><p class="${b.n >= p.n ? '' : 'off'}"><b>${esc(p.name)}</b><br>${esc(p.description)}</p>`).join('') }; }
    if (k === 'follow') return { tone: 'plain', title: s.follow?.on ? 'Ti avviso' : 'Avvisami', kind: 'Obiettivo della build', body: '<p>Quando ti arriva un\'armatura nuova, la confronto con questa build: statistiche e set. Ti avviso solo se serve davvero, e dico quanto ti avvicina.</p><p>Tieni BlueGhost aperto mentre giochi: rileggo i tuoi oggetti ogni tre minuti.</p>' };
    if (k === 'smod') { const e = (P.m.statMods || [])[Object.keys(ARMOR).indexOf(a)]; if (!e) return null; const free = e.cap - e.used - (e.stat != null ? e.cost : 0);
      return { tone: 'mod', title: e.stat != null ? `${s.statNames[e.stat]} +10` : 'Mod da +10', kind: `${ARMOR[a]} · ${e.cost} energia`, body: `<p>${e.stat != null ? `Aggiunge 10 punti a <b>${esc(s.statNames[e.stat])}</b>.${!e.room ? ` <b class="neg">Non ci sta: servono ${e.cost} di energia e ne restano ${Math.max(0, e.cap - e.used)}.</b> Togli una mod da combattimento o spostala su un altro pezzo.` : ''}` : e.room ? 'Posto libero: scegli la statistica da alzare di 10.' : `<b class="neg">Non c\'è energia</b>: le mod da combattimento ne usano ${e.used} su ${e.cap}.`}</p><p>Energia del pezzo: ${e.used + (e.stat != null ? e.cost : 0)}/${e.cap}${free > 0 ? ` · ne restano ${free}` : ''}.</p>` }; }
    if (k === 'mod') { const m = P.armor(a).mods.list[Number(b)]; return m && { tone: 'mod', title: m.name, kind: `Mod · ${ARMOR[a]} · ${m.cost} energia`, img: m.icon, body: para(m.desc) }; }
    if (k === 'relic' && P.m.relic) { const on = P.m.relic.tiers.flatMap(t => t.perks).filter(p => p.on);
      return { tone: 'leg', title: P.m.relic.name, kind: 'Manufatto', img: P.m.relic.icon, body: `<h4>Caratteristiche applicate <span>${on.length}/7</span></h4><ul class="gx-tip-perks">${on.map(p => `<li>${ic(esc, p.icon)}<span><b>${esc(p.name)}</b></span></li>`).join('') || '<li><span><small>Nessuna ancora</small></span></li>'}</ul>` }; }
    if (k === 'art') { const p = P.m.relic?.tiers[Number(a)]?.perks[Number(b)]; return p && { tone: 'teal', title: p.name, kind: `Caratteristica del manufatto${p.on ? ' · applicata' : ''}`, img: p.icon, body: para(p.desc) }; }
    if (k === 'shield' && P.act) { const cap = (t) => t[0].toUpperCase() + t.slice(1), miss = P.shields.filter(x => x.state === 'miss');
      return { tone: 'plain', title: 'Scudi', kind: `${P.act.name} · ${P.act.label}`,
        body: `<p class="${miss.length ? 'neg' : 'pos'}">${miss.length ? `Nessuna arma ${miss.map(x => x.e).join(' o ')}: quegli scudi si rompono lentamente. Cambia un'arma di elemento.` : 'Hai un\'arma per ogni scudo dell\'attività.'}</p>
          <ul class="gx-tip-perks">${P.shields.map(x => `<li>${ic(esc, P.m.elements?.[x.e])}<span><b class="${x.state === 'miss' ? 'neg' : ''}">${cap(x.e)}</b><small>${x.by.length ? esc(x.by.join(', ')) : x.sub ? 'Solo le abilità della sottoclasse' : 'Nessuna arma né abilità'}</small></span></li>`).join('')}</ul>` }; }
    if (k === 'champ') {
      const icon = (c) => ic(esc, P.m.champs?.[c]);
      if (a === 'all') { const cap = (t) => t[0].toUpperCase() + t.slice(1);
        const head = !P.act ? '<p>Scegli l\'attività nella guida per sapere quali campioni ci sono.</p>'
          : !P.need.size ? `<p>In <b>${esc(P.act.name)}</b> (${esc(P.act.label)}) Bungie non dichiara campioni.</p>`
          : P.missing.length ? `<p class="neg">In <b>${esc(P.act.name)}</b> (${esc(P.act.label)}) ci sono ${P.missing.map(c => `<b>${CHAMP[c][1]}</b>`).join(' e ')} e nessuna tua arma li ferma: cambia un\'arma o usa una caratteristica del manufatto.</p>`
          : `<p class="pos">In <b>${esc(P.act.name)}</b> (${esc(P.act.label)}) fermi tutti i campioni che ci sono.</p>`;
        return { tone: 'plain', title: 'Campioni', kind: P.act ? `${P.act.name} · ${P.act.label}` : `Ne fermi ${P.stops.size} tipi su 3 con le armi`, body: `${head}<ul class="gx-tip-perks">${[1, 2, 3].map(c => { const by = Object.keys(WEAPON).map(P.weapon).filter(w => w.stops === c && w.name).map(w => w.name), miss = P.need.has(c) && !by.length;
        return `<li class="${by.length || miss ? '' : 'off'}">${icon(c)}<span><b class="${miss ? 'neg' : ''}">${cap(CHAMP[c][1])}${P.need.has(c) ? ' · ci sono' : ''}</b><small>${by.length ? esc(by.join(', ')) : 'Nessuna arma li ferma'}</small></span></li>`; }).join('')}</ul>` }; }
      const w = P.weapon(a), c = w.stops || 0;
      if (!w.name) return { tone: 'plain', title: WEAPON[a], kind: 'Slot vuoto', body: '<p>Scegli un\'arma per sapere quali campioni ferma.</p>' };
      return c ? { tone: 'plain', title: CHAMP[c][0], kind: `${w.name} · ${WEAPON[a]}`, img: P.m.champs?.[c], body: `<p>Ferma i <b>${CHAMP[c][1]}</b>${w.ex ? ', come dichiara l\'esotica' : w.frame ? `, grazie al telaio <b>${esc(w.frame)}</b>` : ''}.</p>` }
        : { tone: 'plain', title: 'Nessun campione', kind: `${w.name} · ${WEAPON[a]}`, body: `<p>${w.frame ? `Il telaio <b>${esc(w.frame)}</b>` : 'Quest\'arma'} non ferma i campioni da solo: servono le caratteristiche del manufatto o un\'altra arma.</p>` };
    }
    if (k === 'stat') { const R = realOf(s);
      if (a === 'total' && R) { const short = s.targets.map((t, i) => (t || 0) - R.total[i]).map((d, i) => d > 0 ? `${s.statNames[i]} ${d}` : '').filter(Boolean);
        return { tone: 'plain', title: 'Statistiche della build', kind: `${R.pieces} pezzi su 5 scelti`, body: `<p>Armature, mod e frammenti danno <b>${R.total.reduce((x, v) => x + v, 0)}</b> punti; gli obiettivi ne chiedono ${s.targets.reduce((x, v) => x + (v || 0), 0)}.</p><p>${short.length ? `Mancano: <b class="neg">${esc(short.join(', '))}</b>.` : '<b class="pos">Tutti gli obiettivi raggiunti.</b>'}</p>${totalParts(R, s, esc)}` }; }
      if (a === 'total') return { tone: 'plain', title: 'Obiettivi delle statistiche', kind: 'Somma dei valori che vuoi raggiungere', body: '<p>Clic per scegliere obiettivi, ordine e massimi, e trovare le armature tra le tue che ci arrivano.</p>' };
      const i = Number(a), D = STAT_DEFS[i], v = R ? R.total[i] : Math.max(0, s.bonus[i] || 0), lv1 = Math.min(100, v), lv2 = Math.max(0, Math.min(100, v - 100));
      const levels = `<div class="gx-tip-lv"><p><b>Primo livello</b> · da 0 a 100<span><u style="width:${lv1}%"></u></span><small>${lv1 >= 100 ? 'Pieno' : `${lv1} su 100`}</small></p>
        <p class="${v >= 100 ? 'on' : ''}"><b>Secondo livello</b> · da 100 a 200<span><u style="width:${lv2}%"></u></span><small>${v >= 100 ? `Attivo: ${lv2} su 100` : `Si apre a 100: mancano ${100 - v}`}</small></p></div>`;
      return { tone: 'plain', title: s.statNames[i], img: D?.icon, kind: s.ignored?.has(i) ? 'Ignorata dalla ricerca delle armature' : 'Attributo del Guardiano',
        body: `${D?.desc ? `<p>${esc(D.desc)}</p>` : ''}${levels}${R ? `<p>Armature <b>${R.armor[i]}</b>${R.grown && R.grow[i] ? ` (con ${R.grow[i]} di capolavoro)` : ''}${R.mods[i] ? ` · mod <b class="pos">+${R.mods[i]}</b>` : ''}${s.bonus[i] ? ` · frammenti <b class="${s.bonus[i] < 0 ? 'neg' : 'pos'}">${s.bonus[i] > 0 ? '+' : ''}${s.bonus[i]}</b>` : ''} = <b>${R.total[i]}</b>${(s.targets[i] || 0) > R.total[i] ? ` · mancano <b class="neg">${s.targets[i] - R.total[i]}</b>` : ''}</p>${!R.grown && R.grow[i] ? `<p>Al capolavoro: <b>${R.full[i]}</b> (+${R.grow[i]})</p>` : ''}` : ''}<p>Obiettivo: <b>${s.targets[i] || 'nessuno'}</b>${s.maxes?.[i] < 200 ? ` · massimo ${s.maxes[i]}` : ''}</p>${s.bonus[i] ? `<p>Frammenti: <b class="${s.bonus[i] < 0 ? 'neg' : 'pos'}">${s.bonus[i] > 0 ? '+' : ''}${s.bonus[i]}</b></p>` : ''}` }; }
    return null;
  };
  let on = null;
  const hide = () => { card.hidden = true; on = null; };
  const showFor = (el) => {
    if (!document.contains(root)) { card.remove(); return; }
    if (el === on) return;
    const t = el.dataset.tip && make(el.dataset.tip);
    if (!t) return hide();
    on = el;
    const els = parts(summary()).el;
    card.style.setProperty('--el', els);
    card.className = `gx-tip tone-${t.tone}`;
    card.innerHTML = `<header>${t.img ? `<img src="${esc(t.img)}" alt="">` : ''}<div><b>${esc(t.title)}</b><small>${esc(t.kind || '')}</small></div></header>
      <div class="gx-tip-b">${t.body || ''}${t.mods ? `<h4>Mod <span>${t.mods.used || 0}/11 energia</span></h4><ul class="gx-tip-perks">${t.mods.list.map(m => `<li>${ic(esc, m.icon)}<span><b>${esc(m.name)}</b><small>${esc((m.desc || '').split('\n')[0])}</small></span></li>`).join('') || '<li><span><small>Nessuna mod</small></span></li>'}</ul>` : ''}</div>
      ${el.matches('[data-open], a[href]') ? `<footer><kbd>Clic</kbd> ${el.matches('a[href]') ? 'Apri' : 'Cambia'}</footer>` : ''}`;
    card.hidden = false;
    const r = el.getBoundingClientRect(), w = card.offsetWidth, h = card.offsetHeight, gap = 14;
    // Come in gioco: la scheda si apre verso il centro dello schermo, mai oltre il bordo.
    const vw = document.documentElement.clientWidth, toLeft = r.left + r.width / 2 > vw / 2 || r.right + gap + w > vw - 8;
    const left = toLeft ? Math.max(8, r.left - gap - w) : r.right + gap;
    card.style.left = `${left}px`;
    card.style.top = `${Math.max(66, Math.min(innerHeight - h - 8, r.top + r.height / 2 - h / 2))}px`;
  };
  root.addEventListener('pointerover', (e) => { const el = e.target.closest('[data-tip]'); if (root.classList.contains('bx-open') && !el?.closest('.bx-drawer')) return hide(); if (el && (!el.closest('.bx-drawer') || el.closest('.gx-sheet'))) showFor(el); else if (!e.target.closest('.gx-tip')) hide(); });
  root.addEventListener('pointerleave', hide);
  root.addEventListener('focusin', (e) => { const el = e.target.closest('[data-tip]'); if (el && el.matches(':focus-visible') && !root.classList.contains('bx-open')) showFor(el); });
  root.addEventListener('click', hide);
  addEventListener('scroll', hide, { passive: true });
  addEventListener('hashchange', () => { if (!document.contains(root)) card.remove(); else hide(); });
}

// ---------- Equipaggia e salva (cassetto "fine") ----------
// Come la conferma di una dotazione in gioco: il nome in grande sullo stemma del personaggio, gli otto pezzi in fila
// (segnati se non li hai), poi due azioni: equipaggiare su un personaggio (prima si vedono i passi) e salvare.
// I pulsanti agiscono sul modulo del Builder (#bSave, #bEqPlan): il piano dei passi compare sotto, dove lo scrive il Builder.
export function fineSheet(s, { esc, char = '', msg = '' }) {
  const P = parts(s), F = s.fine || { chars: [], items: [], missing: [], mods: 0 }, have = new Set(F.items.map(i => i.name));
  const ch = F.chars.find(c => c.id === char) || F.chars[0];
  const tile = (it, label) => { const owned = it.name && have.has(it.name), miss = it.name && F.account && !owned;
    return `<span data-name="${esc(it.name || '')}" class="gx-fine-it ${it.ex ? 'ex' : ''} ${!it.name ? 'empty' : ''} ${miss ? 'miss' : ''}" title="${esc(it.name ? `${label}: ${it.name}${miss ? ' · non ce l\'hai' : ''}` : `${label}: vuoto`)}">${it.name ? ic(esc, it.icon) : ''}${miss ? '<i>✕</i>' : ''}<small>${esc(label)}</small></span>`; };
  const guns = Object.entries(WEAPON).map(([k, l]) => tile(P.weapon(k), l)).join(''), arm = Object.entries(ARMOR).map(([k, l]) => tile(P.armor(k), l)).join('');
  const total = Object.keys(WEAPON).filter(k => P.weapon(k).name).length + Object.keys(ARMOR).filter(k => P.armor(k).name).length;
  const own = F.items.length, dflt = `${F.clsName || ''} · ${s.sub?.name || 'senza sottoclasse'}`;
  const todo = [
    F.account ? `<li class="${own === total ? 'ok' : ''}"><b>${own} su ${total}</b> pezzi tra i tuoi oggetti</li>` : '<li>Senza accesso la build resta un link: i pezzi non si possono spostare.</li>',
    ...F.missing.map(n => `<li class="no">${esc(n)}: non ce l'hai, resta fuori</li>`),
    F.lost ? `<li class="no">${F.lost === 1 ? 'Un pezzo non è' : `${F.lost} pezzi non sono`} più tra i tuoi oggetti</li>` : '',
    F.mods ? `<li>${F.mods} mod nella build</li>` : '',
    F.art ? '<li class="half">Il manufatto va impostato in gioco</li>' : ''].filter(Boolean).join('');
  const chars = F.chars.length > 1 ? `<div class="gx-fine-chars">${F.chars.map(c => `<button type="button" class="${c.id === ch.id ? 'on' : ''}" data-fine-char="${esc(c.id)}" aria-pressed="${c.id === ch.id}" style="--emb:url('${esc(c.emblem)}')">${c.badge ? `<img src="${esc(c.badge)}" alt="">` : ''}<b>${esc(F.clsName)}</b><small>◆ ${c.light}</small></button>`).join('')}</div>` : '';
  const equip = !F.account ? '<p>Per indossarla serve l\'accesso con Bungie.</p><a class="gx-fine-btn cta" href="#/me">Accedi con Bungie</a>'
    : !F.chars.length ? `<p>Non hai un personaggio ${esc(F.clsName)}.</p>`
    : `${chars}<button type="button" class="gx-fine-btn cta" data-fine-equip ${own || s.sub ? '' : 'disabled'}>Controlla cosa cambia${F.chars.length > 1 ? '' : ` sul ${esc(F.clsName)}`}</button><p>Prima vedi i passi, poi confermi. Il personaggio deve essere in orbita, in uno spazio sociale o fuori dal gioco.</p>`;
  const save = `${F.account ? `<textarea data-fine-notes maxlength="1000" placeholder="Note: per cosa la usi, cosa ricordarti…" aria-label="Note"></textarea>` : ''}
    <span class="gx-fine-btns">${F.editing ? '<button type="button" class="gx-fine-btn cta" data-fine-save>Salva cambiamenti</button><button type="button" class="gx-fine-btn" data-fine-save-new>Salva come nuova</button>'
      : `<button type="button" class="gx-fine-btn cta" data-fine-save>${F.account ? 'Salva tra le mie dotazioni' : 'Salva in questo browser'}</button>`}<button type="button" class="gx-fine-btn" data-fine-copy>Copia link</button></span>
    <p class="gx-fine-msg" aria-live="polite">${msg || (F.account ? 'Le ritrovi in <a href="#/dotazioni">Dotazioni</a>, su ogni dispositivo.' : '')}</p>`;
  return `<section class="gx-fine">
    <header class="gx-fine-head" style="--emb:url('${esc(ch?.emblem || '')}');--art:url('${esc(P.figure || '')}');--el:${P.el}">
      <span class="gx-diamond sm">${ic(esc, s.sub?.icon)}</span>
      <span class="gx-fine-id"><small>${F.editing ? 'Dotazione salvata' : 'Nuova dotazione'} · ${esc(dflt)}</small>
        <input class="gx-fine-name" data-fine-name value="${esc(s.name || '')}" placeholder="${esc(dflt)}" maxlength="60" aria-label="Nome della build">
        <em>Scrivi un nome; con #hashtag la raggruppi.</em></span></header>
    <div class="gx-fine-kit"><div class="gx-fine-row"><span>Armi</span>${guns}</div><div class="gx-fine-row"><span>Armatura</span>${arm}</div><ul class="gx-fine-todo">${todo}</ul></div>
    <div class="gx-fine-acts"><article class="gx-fine-act"><h4><i>⤓</i>Equipaggia</h4>${equip}</article><article class="gx-fine-act"><h4><i>✦</i>Salva</h4>${save}</article></div>
    <button type="button" class="gx-arm-all" data-arm-all>Vedi la schermata completa</button></section>`;
}

// Mentre "Equipaggia adesso" lavora: sopra i passi una barra "Passo n di N" e i pezzi della dotazione in piccolo,
// che si accendono quando riesce il passo che li nomina; il passo in corso pulsa. Legge le classi che il Builder mette ai passi (ok / no).
export function watchEquip(root) {
  const out = root.querySelector('#bEqOut');
  if (!out || out.dataset.gxWatch) return;
  out.dataset.gxWatch = '1';
  let sig = '';
  const paint = () => {
    const rows = [...out.querySelectorAll('.equip-steps li')], run = out.querySelector('[data-run]');
    if (!rows.length || !run) { out.querySelector('.gx-eq-prog')?.remove(); sig = ''; return; }
    const going = run.disabled || run.hidden, done = rows.filter(r => r.classList.contains('ok') || r.classList.contains('no')).length,
      bad = rows.filter(r => r.classList.contains('no')).length, end = run.hidden;
    const okText = rows.filter(r => r.classList.contains('ok')).map(r => r.querySelector('span')?.textContent || '').join(' | ');
    const pieces = [...root.querySelectorAll('.gx-fine-it[data-name]')].filter(t => t.dataset.name);
    const next = sig = [going, done, bad, end, okText].join('~');
    if (!going) { out.querySelector('.gx-eq-prog')?.remove(); return; }
    rows.forEach((r, i) => r.classList.toggle('now', !end && i === done));
    let bar = out.querySelector('.gx-eq-prog');
    if (!bar) { bar = document.createElement('div'); bar.className = 'gx-eq-prog'; out.querySelector('.equip-steps')?.before(bar); }
    if (bar.dataset.sig === next) return;
    bar.dataset.sig = next;
    const pct = Math.round(done / rows.length * 100);
    bar.className = `gx-eq-prog ${end ? (bad ? 'bad' : 'done') : ''}`;
    bar.innerHTML = `<b>${end ? (bad ? `Finito, ma ${bad === 1 ? 'un passo non è riuscito' : `${bad} passi non sono riusciti`}` : 'Dotazione pronta') : `Passo ${Math.min(done + 1, rows.length)} di ${rows.length}`}</b><small>${pct}%</small>
      <span class="gx-eq-track"><i style="width:${pct}%"></i></span>
      <span class="gx-eq-kit">${pieces.map(t => `<span class="${okText.includes(t.dataset.name) ? 'lit' : ''}" title="${t.dataset.name.replace(/"/g, '&quot;')}">${t.querySelector('img')?.outerHTML || ''}</span>`).join('')}</span>`;
  };
  new MutationObserver(paint).observe(out, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'disabled', 'hidden'] });
}

// ---------- Banco delle mod (cassetto "Mod delle armature") ----------
// Come l'armeria delle armature: in alto i cinque pezzi, poi la vetrina del pezzo scelto con la barra dell'energia (una tacca per punto,
// colorata dalle mod che la usano), i tre posti e la mod da +10; sotto il catalogo delle mod per costo. I pulsanti agiscono su #bMods del Builder.
export function modSheet(s, slot, { esc }) {
  const P = parts(s), C = s.modCat || { slots: {} }, cur = ARMOR[slot] ? slot : 'helmet', S = C.slots[cur];
  if (!S) return '';
  const HUE = ['#e4c35a', '#7fb8ff', '#c99cff'];
  const tabs = `<nav class="gx-arm-tabs n5" aria-label="Pezzi dell'armatura">${Object.entries(ARMOR).map(([k, l]) => { const x = C.slots[k], a = P.armor(k);
    return `<button type="button" class="${k === cur ? 'cur' : ''} ${a.ex ? 'ex' : ''}" data-mod-tab="${k}" aria-pressed="${k === cur}" title="${esc(a.name || l)}">${ic(esc, a.icon)}<span><small>${l}</small><b>${x ? `${x.chosen.length}/3 · ${x.used}/${x.cap}` : '–'}</b></span></button>`; }).join('')}</nav>`;
  const pips = S.chosen.flatMap((m, i) => Array.from({ length: m.cost }, () => `<i style="--c:${HUE[i]}" title="${esc(m.name)}"></i>`));
  const statUse = S.stat ? C.statCost : 0;
  const meter = `<span class="gx-mod-meter" aria-label="Energia ${S.used} di ${S.cap}">${[...pips, ...Array.from({ length: Math.max(0, S.cap - S.used) }, () => '<i></i>')].join('')}</span>`;
  const left = S.cap - S.used, a = P.armor(cur);
  const sockets = [0, 1, 2].map(i => { const m = S.chosen[i];
    return m ? `<button type="button" class="gx-mod-sock" style="--c:${HUE[i]}" data-mod-del="${i}" title="Togli ${esc(m.name)}">${ic(esc, m.icon)}<span><b>${esc(m.name)}</b><small>${m.cost} energia · togli</small></span><em>×</em></button>`
      : '<span class="gx-mod-sock empty"><i>+</i><span><b>Posto libero</b><small>Scegli una mod qui sotto</small></span></span>'; }).join('');
  const show = `<section class="gx-arm-show gx-mod-show">
      <div class="gx-arm-id">${ic(esc, a.icon)}<span><small>${esc(ARMOR[cur])}${S.piece?.now != null && S.piece.now < S.used ? ` · il tuo pezzo oggi ha ${S.piece.now} energia` : ''}</small><b>${esc(a.name || `${ARMOR[cur]}: nessun pezzo scelto`)}</b></span>
        <span class="gx-arm-tot">${S.used}<small>di ${S.cap}</small></span></div>
      ${meter}
      <div class="gx-mod-socks">${sockets}</div>
      <p class="gx-mod-stat ${S.stat ? '' : left < C.statCost ? 'no' : ''}">${S.stat ? `<b>+10 ${esc(S.stat)}</b> · mod da statistica, ${C.statCost} energia a parte` : left < C.statCost ? `Restano ${left} di energia: non c'è spazio per una mod da +10 (ne serve ${C.statCost}).` : `Restano ${left} di energia: c'è spazio per una mod da +10, si sceglie nella scheda delle statistiche.`}</p>
    </section>`;
  const fill = C.fill ? `<div class="gx-mod-fill"><button type="button" class="gx-fine-btn cta" data-mod-fill>${C.fill.all ? 'Parti dalle mod consigliate' : 'Riempi i pezzi vuoti con le mod consigliate'}</button><small>Per ${esc(C.fill.use)}${C.fill.noGuns ? ': scegli prima le armi, così le mod sono del loro elemento' : ''}. È un punto di partenza da adattare.</small></div>` : '';
  const costs = [...new Set(S.all.map(m => m.cost))].sort((x, y) => x - y);
  const tile = (m) => `<button type="button" class="gx-arm-tile gx-mod-tile ${m.n ? 'on' : ''}" data-mod-add="${m.hash}" data-arm-find="${esc(`${m.name} ${m.desc}`.toLowerCase())}" ${m.why ? `disabled title="${esc(m.why)}"` : `title="${esc(m.desc)}"`}>
      ${m.n ? `<i class="gx-arm-on">${m.n > 1 ? `×${m.n}` : 'Messa'}</i>` : ''}<span class="gx-mod-cost">${'◆'.repeat(m.cost)}${m.cheap ? `<small>${m.cheap} col manufatto</small>` : ''}</span>
      <span class="gx-arm-tile-t">${ic(esc, m.icon)}<span><b>${esc(m.name)}</b><small>${esc(m.why || m.desc)}</small></span></span></button>`;
  return `<section class="gx-arm gx-modsheet">${tabs}${show}${fill}
    <div class="gx-arm-rack-h"><b>Mod per ${esc(S.label.toLowerCase())}</b><small>${S.all.length}</small><input type="search" data-arm-q placeholder="Cerca per nome o effetto" aria-label="Cerca tra le mod"></div>
    ${costs.map(c => { const l = S.all.filter(m => m.cost === c); return `<section class="gx-arm-shelf"><h4>Costo ${c}<small>${l.length}</small></h4><div class="gx-arm-grid gx-mod-grid">${l.map(tile).join('')}</div></section>`; }).join('')}
    <button type="button" class="gx-arm-all" data-arm-all>Tutti i pezzi in un elenco</button></section>`;
}
