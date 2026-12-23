// Mappa di una categoria estetica: #/s/estetica/navi. Si trascina come il Direttore di Destiny: al centro ciò che viene prima
// nell'ordine scelto, poi anelli sempre più larghi. Una lente ingrandisce il centro; l'oggetto al centro è quello descritto in basso.
// Tutto è disegnato su un canvas: le voci sono migliaia e le immagini originali sono grandi.
const T = 'DestinyInventoryItemDefinition';
const ORDERS = { tier: ['Rarità', 'Al centro i più rari, verso il bordo i più comuni.'], index: ['Più recenti', 'Al centro gli ultimi arrivati, verso il bordo i più vecchi.'],
  name: ['Nome', 'In ordine alfabetico, dal centro verso il bordo.'], color: ['Colore', 'Ogni direzione è un colore. I più accesi stanno al centro.'] };
const memory = new Map(); // filtri e posizione, per ritrovarli tornando da una scheda
const lists = new Map();
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

async function fetchAll(api, c, sort) {
  const key = `${c.id}:${sort}`;
  if (!lists.has(key)) {
    const page = (offset) => api(`section/estetica?${new URLSearchParams({ ...c.q, sort, limit: 500, offset })}`);
    const job = page(0).then(async first => [first, ...await Promise.all(Array.from({ length: Math.ceil(first.total / 500) - 1 }, (_, i) => page((i + 1) * 500)))].flatMap(p => p.rows));
    lists.set(key, job); job.catch(() => lists.delete(key));
  }
  return lists.get(key);
}

// Cosa ha sbloccato il giocatore, se ha fatto l'accesso (o con il profilo di prova).
async function collection(api) {
  const me = await api('me');
  if (!me.user && !me.demo) return { login: me.loginEnabled };
  const d = await api('me/owned');
  return { demo: d.demo, owned: new Set(d.owned), unknown: new Set(d.unknown) };
}

// Celle di un alveare, anello dopo anello; in ogni anello si gira a partire dall'alto.
function rings(n) {
  const out = [[[0, 0]]];
  const dirs = [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]];
  for (let k = 1, left = n - 1; left > 0; k++) {
    const ring = [];
    let q = 0, r = -k;
    for (const [dq, dr] of dirs) for (let i = 0; i < k; i++) { ring.push([q + r / 2, r]); q += dq; r += dr; }
    const angle = ([x, y]) => (Math.atan2(y * .866, x) + Math.PI * 2.5) % (Math.PI * 2);
    ring.sort((a, b) => angle(a) - angle(b));
    // L'ultimo anello è incompleto: le voci si distribuiscono lungo tutto il giro.
    out.push(left < ring.length ? Array.from({ length: left }, (_, i) => ring[Math.floor(i * ring.length / left)]) : ring);
    left -= ring.length;
  }
  return out;
}

export async function viewMap(ctx, c, cats) {
  const { $app, api, esc, img, fmt, defLink, ARROW, TIERS, swatch, stale } = ctx;
  const big = c.kind === 'shot', colorful = c.kind === 'swatch' || c.kind === 'banner';
  // cw/ch: distanza fra le celle; lens: quanto cresce il centro in più.
  const G = big ? { cw: 250, ch: 150, lens: 1.1, load: 100 } : { cw: 92, ch: 80, lens: .8, load: 18 };
  const st = memory.get(c.id) || { q: '', tier: '', type: '', sort: colorful ? 'color' : 'tier', own: '', cam: null };
  memory.set(c.id, st);

  const raw = await fetchAll(api, c, 'tier');
  if (stale()) return;
  const items = raw.map(r => ({ id: r.id, name: r.name, type: r.type_name || 'Altro', tier: r.tier_type, tierName: r.tier_name, icon: img(r.icon), src: img(big ? r.image || r.icon : r.icon), x: 0, y: 0, tx: 0, ty: 0, a: 0, ta: 0, lit: 1, own: null, thumb: null }));
  const byId = new Map(items.map(i => [i.id, i]));
  const tally = (k, label) => [...items.reduce((m, i) => m.set(i[k], { v: String(i[k]), label: label(i), n: (m.get(i[k])?.n || 0) + 1 }), new Map()).values()];
  const tiers = tally('tier', i => i.tierName).sort((a, b) => b.v - a.v), types = tally('type', i => i.type).sort((a, b) => b.n - a.n);

  $app.innerHTML = `<div class="wx mp" style="--el:${c.color}">
    <canvas class="mp-sky" tabindex="0" role="application" aria-label="Mappa di ${esc(c.name)}. Frecce per spostarsi, Invio per aprire la scheda, più e meno per lo zoom."></canvas>
    <header class="mp-top"><a class="wx-back" href="${ctx.base || "#/s/estetica"}">${ARROW}Estetica</a>
      <details class="wl-menu mp-cat"><summary><h1>${c.name}</h1><i class="nav-chev"></i></summary><div class="wl-pop"><div class="wl-opts">${cats.map(x => `<a href="${ctx.base || "#/s/estetica"}/${x.id}" ${x === c ? 'aria-current="true"' : ''} style="--c:${x.color}"><span>${x.name}</span></a>`).join('')}</div></div></details>
      <p class="mp-say"></p><div class="mp-own"></div></header>
    <div class="mp-tools"></div>
    <section class="mp-info" aria-live="polite"></section>
    <div class="mp-nav"><p class="mp-hint">Trascina per esplorare, rotella per lo zoom</p>
      <div><button type="button" data-z="1.5" aria-label="Avvicina">+</button><button type="button" data-z=".667" aria-label="Allontana">−</button><button type="button" class="mp-all">Tutta la mappa</button></div>
      <canvas class="mp-mini" width="320" height="200" aria-hidden="true"></canvas></div>
    <div class="mp-none" hidden><h2>Niente con questi filtri</h2><button type="button">Azzera filtri</button></div></div>`;
  const root = $app.querySelector('.mp'), sky = root.querySelector('.mp-sky'), g = sky.getContext('2d'), info = root.querySelector('.mp-info'), tools = root.querySelector('.mp-tools');
  const mini = root.querySelector('.mp-mini'), mg = mini.getContext('2d'), none = root.querySelector('.mp-none');
  let W = 0, H = 0, D = 1, shown = [], bounds = { x: 1, y: 1 }, focus = null, hover = null, run = 0, alive = true, glow = [90, 110, 140], aim = glow, miniDots = null;
  const cam = { x: 0, y: 0, z: 1 }, vel = { x: 0, y: 0 };
  let to = null; // meta della telecamera, quando vola da sola

  // ---------- filtri ----------
  const menu = (k, label, list) => {
    const on = st[k] && list.find(o => o.v === st[k]), face = k === 'sort' ? `<span class="wl-dim">Ordina</span> ${esc(on.label)}` : on ? `<b>${esc(on.label)}</b>` : label;
    return list.length < 2 ? '' : `<details class="wl-menu"><summary>${face}<i class="nav-chev"></i></summary><div class="wl-pop"><div class="wl-opts">${list.map(o => `<button type="button" data-k="${k}" data-v="${esc(o.v)}" ${o.v === st[k] ? 'aria-current="true"' : ''} style="--c:${k === 'tier' ? TIERS[o.v] : 'var(--el)'}">${k === 'tier' ? '<i></i>' : ''}<span>${esc(o.label)}</span>${o.n ? `<small>${fmt(o.n)}</small>` : ''}</button>`).join('')}</div></div></details>`;
  };
  const orders = Object.entries(ORDERS).filter(([k]) => k !== 'color' || colorful).map(([v, [label]]) => ({ v, label }));
  tools.innerHTML = `<form><input type="search" placeholder="Cerca per nome" aria-label="Cerca per nome" value="${esc(st.q)}"></form><span class="mp-menus"></span>`;
  const drawMenus = () => { tools.querySelector('.mp-menus').innerHTML = menu('type', 'Tipo', types) + menu('tier', 'Rarità', tiers) + menu('sort', 'Ordina', orders); };
  drawMenus();
  tools.querySelector('form').onsubmit = (e) => e.preventDefault();
  let typing;
  tools.querySelector('input').oninput = (e) => { clearTimeout(typing); typing = setTimeout(() => { st.q = e.target.value.trim(); arrange(); }, 160); };
  tools.addEventListener('click', (e) => {
    const b = e.target.closest('[data-k]');
    if (!b) return;
    st[b.dataset.k] = b.dataset.k !== 'sort' && st[b.dataset.k] === b.dataset.v ? '' : b.dataset.v;
    drawMenus(); arrange();
  });
  root.addEventListener('click', (e) => root.querySelectorAll('.wl-menu[open]').forEach(m => { if (!m.contains(e.target)) m.open = false; }));
  root.addEventListener('keydown', (e) => { const m = e.key === 'Escape' && root.querySelector('.wl-menu[open]'); if (m) { m.open = false; m.querySelector('summary').focus(); } });
  none.querySelector('button').onclick = () => { st.q = st.tier = st.type = st.own = ''; if (mine) drawOwn(); tools.querySelector('input').value = ''; drawMenus(); arrange(); };

  // ---------- collezione ----------
  const ownBox = root.querySelector('.mp-own');
  let mine = null;
  function drawOwn() {
    const n = (v) => items.filter(i => i.own === v).length, have = n('yes'), miss = n('no'), dark = n('unknown');
    ownBox.innerHTML = `<p><b>${fmt(have)}</b> su ${fmt(have + miss)} ${c.fem ? 'sbloccate' : 'sbloccati'}${mine.demo ? ' nel profilo di prova' : ''}${dark ? `<span>${fmt(dark)} non si possono verificare</span>` : ''}</p>
      <div class="mp-bar" aria-hidden="true"><i style="width:${have + miss ? have / (have + miss) * 100 : 0}%"></i></div>
      <div class="mp-seg" role="group" aria-label="Collezione">${[['', c.fem ? 'Tutte' : 'Tutti'], ['yes', c.fem ? 'Sbloccate' : 'Sbloccati'], ['no', 'Mancanti']].map(([v, l]) => `<button type="button" data-own="${v}" aria-pressed="${st.own === v}">${l}</button>`).join('')}</div>`;
  }
  ownBox.onclick = (e) => {
    const b = e.target.closest('[data-own]');
    if (!b || st.own === b.dataset.own) return;
    st.own = b.dataset.own;
    ownBox.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b));
    arrange();
  };
  // Con "Tutti" ciò che manca si spegne. Filtrando per collezione tutto torna acceso, altrimenti i mancanti non si vedrebbero.
  const light = (i) => !mine || st.own ? 1 : i.own === 'no' ? (i === focus || i === hover ? .8 : .16) : i.own === 'unknown' ? .45 : 1;
  const loadOwn = collection(api).then(d => {
    if (!root.isConnected) return;
    if (!d.owned) { st.own = ''; ownBox.innerHTML = d.login ? '<a href="#/me">Accedi per accendere ciò che hai sbloccato</a>' : ''; return; }
    mine = d;
    items.forEach(i => { i.own = d.owned.has(i.id) ? 'yes' : d.unknown.has(i.id) ? 'unknown' : 'no'; });
    drawOwn();
  }).catch(() => { st.own = ''; ownBox.innerHTML = '<p>La tua collezione non è disponibile in questo momento.</p>'; });

  // ---------- disposizione ----------
  let arranging = 0;
  async function arrange(keep) {
    const mine = ++arranging;
    let list = items;
    if (st.sort === 'color') {
      await Promise.all(items.map(async i => { i.look ||= await swatch(i.icon); i.dot = i.look.main; }));
    } else if (st.sort !== 'tier') list = (await fetchAll(api, c, st.sort)).map(r => byId.get(r.id)).filter(Boolean);
    if (mine !== arranging || !root.isConnected) return;
    const q = st.q.toLowerCase();
    list = list.filter(i => (!q || i.name.toLowerCase().includes(q)) && (!st.tier || String(i.tier) === st.tier) && (!st.type || i.type === st.type) && (!st.own || i.own === st.own));
    const first = !shown.length;
    shown = list;
    items.forEach(i => { i.ta = 0; });
    if (st.sort === 'color') list = [...list].sort((a, b) => b.look.sort.d - a.look.sort.d);
    let at = 0;
    bounds = { x: G.cw, y: G.ch };
    for (const ring of rings(list.length)) {
      const some = list.slice(at, at + ring.length); at += ring.length;
      if (st.sort === 'color') some.sort((a, b) => a.look.sort.h - b.look.sort.h);
      some.forEach((i, n) => {
        i.tx = ring[n][0] * G.cw; i.ty = ring[n][1] * G.ch; i.ta = 1;
        if (!i.a) { i.x = i.tx * (first ? 1 : 1.25); i.y = i.ty * (first ? 1 : 1.25); }
        bounds.x = Math.max(bounds.x, Math.abs(i.tx)); bounds.y = Math.max(bounds.y, Math.abs(i.ty));
      });
    }
    root.querySelector('.mp-say').innerHTML = `<b>${fmt(list.length)}</b> ${ORDERS[st.sort][1]}`;
    none.hidden = !!list.length; info.hidden = !list.length;
    drawMini();
    if (keep && st.cam) Object.assign(cam, st.cam);
    else if (first && !calm.matches) { Object.assign(cam, { x: 0, y: 0, z: fit() }); to = { x: 0, y: 0, z: 1, slow: true }; }
    else fly(0, 0, 1);
    vel.x = vel.y = 0;
    wake();
  }
  const fit = () => clamp(Math.min(W / (bounds.x * 2 + G.cw * 2), (H - 120) / (bounds.y * 2 + G.ch * 2)), .02, 1);
  function fly(x, y, z = cam.z) { if (calm.matches) { Object.assign(cam, { x, y, z }); to = null; } else to = { x, y, z }; vel.x = vel.y = 0; wake(); }

  // ---------- immagini ----------
  let busy = 0, want = [];
  const kept = []; // le miniature più vecchie si buttano
  async function make(i, wide, small) {
    const blob = await (await fetch(small ? i.icon : i.src)).blob();
    const cv = document.createElement('canvas'), x = cv.getContext('2d');
    if (big && !small) {
      const full = await createImageBitmap(blob, wide ? {} : { resizeWidth: 720, resizeHeight: 405, resizeQuality: 'medium' });
      cv.width = wide ? 1100 : 480; cv.height = cv.width * .6;
      const sw = full.width * .68, sh = sw * .6;
      x.drawImage(full, full.width * .32, clamp(full.height * .48 - sh / 2, 0, full.height), sw, sh, 0, 0, cv.width, cv.height);
      full.close();
      // Sfumata in tondo: resta l'oggetto, senza il riquadro della foto.
      x.globalCompositeOperation = 'destination-in'; x.scale(cv.width / 2, cv.height / 2); x.translate(1, 1);
      const m = x.createRadialGradient(0, 0, 0, 0, 0, 1);
      m.addColorStop(0, '#000'); m.addColorStop(.62, '#000'); m.addColorStop(.82, '#0006'); m.addColorStop(1, '#0000');
      x.fillStyle = m; x.fillRect(-1, -1, 2, 2);
    } else {
      const full = await createImageBitmap(blob);
      cv.width = cv.height = 96; hex(x, 48, 48, 48); x.clip(); x.drawImage(full, 0, 0, 96, 96); full.close();
    }
    return cv;
  }
  function pump() {
    want.sort((a, b) => a.r - b.r);
    while (busy < 8 && want.length) {
      const { i, small } = want.shift();
      if (small) {
        if (i.small || i.smallBusy) continue;
        i.smallBusy = true; busy++;
        make(i, false, true).then(t => { i.small = t; }).catch(() => {}).finally(() => { busy--; wake(); });
        continue;
      }
      if (i.thumb || i.loading) continue;
      i.loading = true; busy++;
      make(i).then(t => { i.thumb = t; i.born = performance.now(); i.rgb = vivid(t); kept.push(i); if (kept.length > (big ? 240 : 1600)) { const o = kept.shift(); if (o !== focus) o.thumb = null; else kept.push(o); } })
        .catch(() => { i.failed = true; }).finally(() => { i.loading = false; busy--; if (i === focus) aim = i.rgb || aim; wake(); });
    }
  }
  const px = Object.assign(document.createElement('canvas'), { width: 24, height: 16 }).getContext('2d', { willReadFrequently: true });
  // La tinta più viva dell'immagine: colora la luce della mappa e le scritte.
  function vivid(cv) {
    px.clearRect(0, 0, 24, 16); px.drawImage(cv, 0, 0, 24, 16);
    const p = px.getImageData(0, 0, 24, 16).data; let s = [0, 0, 0], w = 0;
    let bins = Array.from({ length: 6 }, () => [0, 0, 0, 0]);
    for (let k = 0; k < p.length; k += 4) {
      const [r, gr, b, a] = [p[k], p[k + 1], p[k + 2], p[k + 3]], hi = Math.max(r, gr, b), d = (hi - Math.min(r, gr, b)) / 255;
      if (a < 90 || d < .15) continue;
      const bin = bins[hi === r ? (gr > b ? 0 : 1) : hi === gr ? (r > b ? 2 : 3) : (r > gr ? 4 : 5)], k2 = d * d;
      bin[0] += r * k2; bin[1] += gr * k2; bin[2] += b * k2; bin[3] += k2;
    }
    const top = bins.reduce((a, b) => (b[3] > a[3] ? b : a)); [s, w] = [top.slice(0, 3), top[3]];
    if (w < .3) return [170, 188, 210];
    const v = s.map(n => n / w), lift = 225 / Math.max(...v);
    return v.map(n => Math.round(Math.min(255, n * lift * .85 + 34)));
  }
  function hex(x, cx, cy, r) { x.beginPath(); for (let k = 0; k < 6; k++) { const a = Math.PI / 3 * k + Math.PI / 6; x.lineTo(cx + r * 1.12 * Math.cos(a), cy + r * 1.12 * Math.sin(a)); } x.closePath(); }

  // ---------- disegno ----------
  const lens = () => { const B = Math.min(W, H) * .34, on = clamp((cam.z - .3) / .5, 0, 1); return { B, k: G.lens * on * (W < 700 ? .6 : 1) }; };
  const middle = () => [W / 2, H * .45];
  function place(i, L, mx, my) {
    const vx = (i.x - cam.x) * cam.z, vy = (i.y - cam.y) * cam.z, r = Math.hypot(vx, vy);
    const push = r < .5 ? 1 + L.k : 1 + L.k * L.B * (1 - Math.exp(-r / L.B)) / r;
    i.sx = mx + vx * push; i.sy = my + vy * push; i.s = cam.z * (1 + L.k * Math.exp(-r / L.B)); i.r = r;
  }
  function draw(now) {
    const L = lens(), [mx, my] = middle(), list = [];
    let near = null;
    g.setTransform(D, 0, 0, D, 0, 0);
    g.fillStyle = '#101218'; g.fillRect(0, 0, W, H);
    const light = g.createRadialGradient(mx, my, 0, mx, my, Math.max(W, H) * .6);
    light.addColorStop(0, `rgba(${glow.map(Math.round)}, .3)`); light.addColorStop(1, `rgba(${glow.map(Math.round)}, 0)`);
    g.fillStyle = light; g.fillRect(0, 0, W, H);
    for (const i of items) {
      if (i.a < .01 && !i.ta) continue;
      place(i, L, mx, my);
      if (i.ta && (!near || i.r < near.r)) near = i;
      const w = G.cw * i.s;
      if (i.sx > -w && i.sx < W + w && i.sy > -w && i.sy < H + w) list.push(i);
    }
    list.sort((a, b) => a.s - b.s);
    want = [];
    for (const i of list) {
      const w = G.cw * i.s * (big ? 1.12 : .94), h = big ? w * .6 : w, edge = clamp(1.15 - i.r / (Math.max(W, H) * .75), .35, 1) * i.lit;
      if (w > G.load && !i.thumb && !i.loading && !i.failed && i.ta) want.push({ i, r: i.r });
      // Da lontano le foto lasciano il posto alle icone, in esagoni come le altre categorie.
      const far = big && w <= G.load;
      if (far && w > 18 && !i.small && !i.smallBusy && i.ta) want.push({ i, r: i.r, small: true });
      const t = far ? i.small : i === focus && i.wide ? i.wide : i.thumb;
      const fade = !t ? 0 : far ? 1 : clamp((now - i.born) / 350, 0, 1);
      if (fade < 1 || w < 9) {
        g.globalAlpha = i.a * edge * (w < 40 ? .9 : .28) * (1 - (w < 9 ? 0 : fade));
        g.fillStyle = i.dot || TIERS[i.tier] || '#8597ad';
        const d = Math.max(1.6, far ? w * .24 : big ? w * .03 : w * .46);
        if ((big && !far) || w < 9) { g.beginPath(); g.arc(i.sx, i.sy, d, 0, 7); } else hex(g, i.sx, i.sy, d);
        g.fill();
      }
      if (t && w >= 9) {
        g.globalAlpha = i.a * edge * fade;
        const lift = i === hover && i !== focus ? 1.08 : 1;
        const dw = (far ? h * .86 : w) * lift, dh = (far ? h * .86 : h) * lift;
        g.drawImage(t, i.sx - dw / 2, i.sy - dh / 2, dw, dh);
      }
      if (i === focus && !big && w > 60) { g.globalAlpha = i.a; g.strokeStyle = '#fff'; g.lineWidth = 2.5; hex(g, i.sx, i.sy, w / 2 + 2); g.stroke(); }
      const label = i !== focus && (i === hover || (big && w > 250)) && w > 30;
      if (label) {
        g.globalAlpha = i.a * (i === hover ? 1 : clamp((w - 250) / 60, 0, .85) * Math.max(.45, i.lit));
        g.font = `600 14px ${getComputedStyle(document.body).fontFamily}`; g.textAlign = 'center'; g.lineWidth = 4; g.strokeStyle = '#101218cc'; g.fillStyle = '#fff';
        const y = i.sy + h * (big ? .44 : .6) + 8;
        if (i !== hover && (y < 140 || y > H - 190)) continue; // lì ci sono i testi della pagina
        g.strokeText(i.name, i.sx, y); g.fillText(i.name, i.sx, y);
      }
    }
    g.globalAlpha = 1;
    pump();
    if (near && near !== focus) setFocus(near);
    // riquadro della minimappa
    mg.clearRect(0, 0, 320, 200); if (miniDots) mg.drawImage(miniDots, 0, 0);
    const k = miniScale(), vw = W / cam.z * k, vh = H / cam.z * k;
    mg.strokeStyle = '#fff'; mg.lineWidth = 2.5; mg.strokeRect(160 + cam.x * k - Math.max(10, vw) / 2, 100 + cam.y * k - Math.max(7, vh) / 2, Math.max(10, vw), Math.max(7, vh));
  }
  const miniScale = () => Math.min(150 / (bounds.x + G.cw), 92 / (bounds.y + G.ch));
  function drawMini() {
    miniDots = Object.assign(document.createElement('canvas'), { width: 320, height: 200 });
    const x = miniDots.getContext('2d'), k = miniScale(), d = clamp(G.ch * k * .8, 1.6, 9);
    for (const i of shown) { x.globalAlpha = Math.max(.22, !mine || st.own || i.own === 'yes' ? 1 : i.own === 'no' ? .22 : .45); x.fillStyle = i.dot && st.sort === 'color' ? i.dot : TIERS[i.tier] || '#8597ad'; x.fillRect(160 + i.tx * k - d / 2, 100 + i.ty * k - d / 2, d, d); }
  }

  function frame(now) {
    run = 0;
    if (!alive || !root.isConnected) return stop();
    let moving = false;
    if (to) {
      const e = to.slow ? .055 : .13;
      cam.x += (to.x - cam.x) * e; cam.y += (to.y - cam.y) * e; cam.z *= (to.z / cam.z) ** e;
      if (Math.hypot(to.x - cam.x, to.y - cam.y) * cam.z < .4 && Math.abs(to.z / cam.z - 1) < .003) { Object.assign(cam, { x: to.x, y: to.y, z: to.z }); to = null; }
      moving = true;
    } else if (!pointers.size && Math.hypot(vel.x, vel.y) > .15) {
      cam.x -= vel.x / cam.z; cam.y -= vel.y / cam.z; vel.x *= .93; vel.y *= .93; moving = true;
      // Finita la spinta, l'oggetto più vicino va al centro.
      if (Math.hypot(vel.x, vel.y) <= .6) settle();
    }
    if (!to) { cam.x = clamp(cam.x, -bounds.x, bounds.x); cam.y = clamp(cam.y, -bounds.y, bounds.y); }
    const step = calm.matches ? 1 : .12;
    for (const i of items) {
      if (Math.abs(i.tx - i.x) + Math.abs(i.ty - i.y) > .3) { i.x += (i.tx - i.x) * step; i.y += (i.ty - i.y) * step; moving = true; }
      if (Math.abs(i.ta - i.a) > .01) { i.a += (i.ta - i.a) * step; moving = true; } else i.a = i.ta;
      const lit = light(i);
      if (Math.abs(lit - i.lit) > .01) { i.lit += (lit - i.lit) * step; moving = true; } else i.lit = lit;
      if (i.thumb && now - i.born < 360) moving = true;
    }
    if (glow.some((v, n) => Math.abs(aim[n] - v) > 1)) { glow = glow.map((v, n) => v + (aim[n] - v) * .08); moving = true; }
    draw(now);
    st.cam = to ? { x: to.x, y: to.y, z: to.z } : { ...cam };
    if (moving) wake();
  }
  function wake() { if (!run && alive) run = requestAnimationFrame(frame); }
  function settle() { vel.x = vel.y = 0; if (focus && cam.z > .55) fly(focus.tx, focus.ty); }

  // ---------- oggetto al centro ----------
  let telling;
  function setFocus(i) {
    if (focus) focus.wide = null;
    focus = i; aim = i.rgb || aim;
    root.style.setProperty('--el', i.rgb ? `rgb(${i.rgb})` : c.color);
    const same = i.type === c.name || types.length < 2;
    info.innerHTML = `<p style="--c:${TIERS[i.tier] || '#8597ad'}"><i></i>${esc(i.tierName || '')}${same ? '' : `, ${esc(i.type)}`}</p><h2>${esc(i.name)}</h2><p class="mp-fl"></p>${status(i)}<a href="${defLink(T, i.id)}">Apri la scheda ${ARROW}</a>`;
    clearTimeout(telling);
    telling = setTimeout(async () => {
      if (focus !== i || !root.isConnected) return;
      if (i.rgb) root.style.setProperty('--el', `rgb(${i.rgb})`);
      const [d] = await Promise.all([api(`def/${T}/${i.id}`).catch(() => null), big ? make(i, true).then(t => { if (focus === i) { i.wide = t; wake(); } }).catch(() => {}) : null]);
      if (focus !== i || !d) return;
      info.querySelector('.mp-fl').textContent = d.def.flavorText || '';
      // A ciò che manca serve sapere dove si trova.
      const from = i.own === 'no' && d.item?.collectible?.source;
      if (from) info.querySelector('.mp-st span').textContent = from;
      if (d.def.secondarySpecial) info.insertAdjacentHTML('afterbegin', `<img class="mp-band" src="${img(d.def.secondarySpecial)}" alt="">`);
      if (i.rgb) root.style.setProperty('--el', `rgb(${i.rgb})`);
    }, 260);
  }
  function status(i) {
    if (!i.own) return '';
    return `<p class="mp-st ${i.own}">${{ yes: c.fem ? 'Sbloccata' : 'Sbloccato', no: c.fem ? 'Non ancora sbloccata' : 'Non ancora sbloccato', unknown: 'Bungie non segna questo oggetto nella collezione' }[i.own]}<span></span></p>`;
  }
  const open = (i) => { location.hash = defLink(T, i.id); };

  // ---------- comandi ----------
  const pointers = new Map();
  let moved = 0, gap = 0;
  const spot = (e) => { const b = sky.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  const under = ([x, y]) => { let best = null, d = 1e9; for (const i of shown) { const w = G.cw * i.s * .5, h = G.ch * i.s * .55, dx = Math.abs(i.sx - x), dy = Math.abs(i.sy - y); if (dx < w && dy < h && dx + dy < d) { d = dx + dy; best = i; } } return best; };
  const zoom = (k, at) => {
    const z = clamp(cam.z * k, Math.min(fit(), 1), 1.7), [mx, my] = middle(), [x, y] = at || [mx, my];
    // Il punto sotto il cursore resta dov'è.
    cam.x += (x - mx) * (1 / cam.z - 1 / z); cam.y += (y - my) * (1 / cam.z - 1 / z); cam.z = z; to = null; wake();
  };
  const known = () => root.classList.add('used');
  sky.onpointerdown = (e) => { if (e.button) return; sky.setPointerCapture(e.pointerId); pointers.set(e.pointerId, spot(e)); if (pointers.size === 1) moved = 0; gap = 0; to = null; vel.x = vel.y = 0; root.classList.add('grab'); };
  sky.onpointermove = (e) => {
    const p = spot(e), old = pointers.get(e.pointerId);
    if (!old) { const h = e.pointerType === 'mouse' ? under(p) : null; if (h !== hover) { hover = h; sky.style.cursor = h ? 'pointer' : ''; wake(); } return; }
    pointers.set(e.pointerId, p);
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()], now = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (gap) zoom(now / gap, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
      gap = now; moved = 99; return;
    }
    const dx = p[0] - old[0], dy = p[1] - old[1];
    moved += Math.abs(dx) + Math.abs(dy);
    if (moved < 6) return;
    // Dentro la lente tutto è più grande: si divide anche per quella, così l'oggetto segue il dito.
    const s = 1 + lens().k * .6;
    cam.x -= dx / cam.z / s; cam.y -= dy / cam.z / s; vel.x = vel.x * .5 + dx / s * .5; vel.y = vel.y * .5 + dy / s * .5; hover = null; known(); wake();
  };
  sky.onpointerup = sky.onpointercancel = (e) => {
    if (!pointers.delete(e.pointerId)) return;
    if (pointers.size) return;
    root.classList.remove('grab');
    if (moved < 6 && e.type === 'pointerup') { const i = under(spot(e)); if (i && i === focus && cam.z > .5) open(i); else if (i) { fly(i.tx, i.ty, Math.max(cam.z, 1)); known(); } return; }
    if (Math.hypot(vel.x, vel.y) < 1 || calm.matches) settle();
    wake();
  };
  sky.onpointerleave = () => { if (hover) { hover = null; wake(); } };
  sky.addEventListener('wheel', (e) => { e.preventDefault(); zoom(Math.exp(-clamp(e.deltaY, -120, 120) * (e.ctrlKey ? .01 : .0022)), spot(e)); known(); }, { passive: false });
  sky.onkeydown = (e) => {
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (e.key === 'Enter' && focus) return open(focus);
    if (e.key === '+' || e.key === '-') return zoom(e.key === '+' ? 1.3 : .77);
    if (!d || !focus) return;
    e.preventDefault();
    let best = null, score = 1e9;
    for (const i of shown) { const x = (i.tx - focus.tx) / G.cw, y = (i.ty - focus.ty) / G.ch, along = x * d[0] + y * d[1], off = Math.abs(x * d[1]) + Math.abs(y * d[0]); if (along > .4 && along + off * 2 < score) { score = along + off * 2; best = i; } }
    if (best) { fly(best.tx, best.ty, Math.max(cam.z, .8)); known(); }
  };
  root.querySelectorAll('[data-z]').forEach(b => { b.onclick = () => fly(cam.x, cam.y, clamp((to?.z || cam.z) * b.dataset.z, Math.min(fit(), 1), 1.7)); });
  root.querySelector('.mp-all').onclick = () => fly(0, 0, fit());
  const jump = (e) => { const b = mini.getBoundingClientRect(), k = miniScale(); fly(clamp(((e.clientX - b.left) / b.width * 320 - 160) / k, -bounds.x, bounds.x), clamp(((e.clientY - b.top) / b.height * 200 - 100) / k, -bounds.y, bounds.y), Math.max(cam.z, .6)); };
  mini.onpointerdown = (e) => { mini.setPointerCapture(e.pointerId); jump(e); };
  mini.onpointermove = (e) => { if (mini.hasPointerCapture(e.pointerId)) jump(e); };
  mini.onpointerup = () => { to = null; settle(); wake(); };

  const size = () => { W = sky.clientWidth; H = sky.clientHeight; D = Math.min(2, devicePixelRatio || 1); sky.width = W * D; sky.height = H * D; wake(); };
  const watch = new ResizeObserver(size); watch.observe(sky);
  function stop() { alive = false; watch.disconnect(); }
  size();
  // Con un filtro sulla collezione già scelto bisogna sapere prima cosa è sbloccato.
  if (st.own) await loadOwn;
  if (stale()) return stop();
  await arrange(!!st.cam);
  loadOwn.then(() => { if (mine && root.isConnected) { drawMini(); if (focus) setFocus(focus); wake(); } });
}
