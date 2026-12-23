// Due pagine del Mondo. #/s/valute è la Zecca: ogni valuta è una moneta, quella scelta gira in grande al centro,
// con quante ne hai. #/s/altro è la Bacheca: gli artefatti stagionali a tutto schermo, le taglie divise per chi le dà,
// le imprese come stendardi. Con un filtro nell'indirizzo (?tab=…) resta l'elenco completo di sempre.
const T = 'DestinyInventoryItemDefinition';
const calm = matchMedia('(prefers-reduced-motion: reduce)');

// ---------- la Zecca ----------
const GROUPS = [
  ['Valuta', 'Valute', 'Si spendono dai mercanti e non occupano spazio.', 'valute'],
  ['Engramma', 'Engrammi', 'Si decifrano dai mercanti delle loro attività.', 'valute'],
  ['Valuta evento', 'Valute degli eventi', 'Valgono solo finché dura l’evento.', 'valute'],
  ['Materiale', 'Materiali', 'Per potenziare, forgiare e sbloccare.', 'materiali'],
];

export async function viewMint(params, { $app, api, esc, img, fmt, defLink, ARROW, TIERS, profile, stale }) {
  const [cur, mat, me] = await Promise.all([api('section/valute?tab=valute&limit=200'), api('section/valute?tab=materiali&limit=200'), profile().catch(() => null)]);
  if (stale()) return;
  const all = [...cur.rows, ...mat.rows].map(r => ({ ...r, type_name: r.type_name || 'Valuta' }));
  // Valute del portafoglio che il manifest non mette fra valute e materiali (come il Messaggio esotico): finiscono fra i materiali.
  const extra = (me?.currencies || []).filter(c => !all.some(r => r.id === c.hash || r.name === c.name));
  const defs = await Promise.all(extra.map(c => api(`def/${T}/${c.hash}`).catch(() => null)));
  if (stale()) return;
  extra.forEach((c, i) => {
    const d = defs[i]?.def;
    all.push({ id: c.hash, name: c.name, icon: c.icon, type_name: 'Materiale', description: d?.displayProperties?.description || '',
      tier_type: d?.inventory?.tierType || 0, tier_name: d?.inventory?.tierTypeName || '' });
  });
  // Quante ne hai: le valute del profilo, più quelle che stanno nel deposito.
  const have = new Map();
  for (const c of me?.currencies || []) have.set(c.name, c.quantity);
  for (const it of me?.vault || []) if (it.quantity > 1 && all.some(r => r.name === it.name)) have.set(it.name, (have.get(it.name) || 0) + it.quantity);
  const groups = GROUPS.map(([type, name, say, tab]) => ({ name, say, tab, rows: all.filter(r => r.type_name === type) })).filter(g => g.rows.length);
  const other = all.filter(r => !GROUPS.some(([t]) => t === r.type_name));
  if (other.length) groups[0].rows.push(...other);
  const first = all.find(r => r.name === 'Lumen') || all[0];
  const tint = (r) => TIERS[r.tier_type] && r.tier_type > 1 ? TIERS[r.tier_type] : '#8a99ad';
  const slices = Array.from({ length: 19 }, (_, i) => `<i style="--z:${i - 9}px"></i>`).join('');
  $app.innerHTML = `<div class="vz">
    <section class="vz-open" aria-label="La moneta scelta">
      ${me?.currencies?.length ? `<div class="vz-wallet" aria-label="Il tuo portafoglio">${me.currencies.map(c => `<button type="button" data-name="${esc(c.name)}"><img src="${img(c.icon)}" alt=""><span>${fmt(c.quantity)} <small>${esc(c.name)}</small></span></button>`).join('')}</div>` : ''}
      <div class="vz-stage"><div class="vz-coin">${slices}<div class="vz-face"><img alt=""></div><div class="vz-face back"><img alt=""></div></div><div class="vz-shadow"></div></div>
      <div class="vz-say" aria-live="polite"></div>
    </section>
    <div class="vz-tray">${groups.map(g => `<section class="vz-group"><header><h2>${g.name}</h2><p>${g.say}</p><a href="#/s/valute?tab=${g.tab}">Vedi l’elenco</a></header>
      <div class="vz-row">${g.rows.map(r => `<button type="button" class="vz-c" data-id="${r.id}" style="--t:${tint(r)}" aria-pressed="false"><span><img loading="lazy" src="${img(r.icon)}" alt=""></span><b>${esc(r.name)}</b>${have.has(r.name) ? `<small>${fmt(have.get(r.name))}</small>` : ''}</button>`).join('')}</div></section>`).join('')}</div></div>`;

  const root = $app.querySelector('.vz'), coin = root.querySelector('.vz-coin'), say = root.querySelector('.vz-say'), open = root.querySelector('.vz-open');
  const byId = new Map(all.map(r => [r.id, r]));
  let counting = 0;
  const count = (el, to) => {
    const mine = ++counting, from = 0, t0 = performance.now(), dur = calm.matches ? 0 : 900;
    const step = (now) => { if (mine !== counting) return; const k = dur ? Math.min(1, (now - t0) / dur) : 1; el.textContent = fmt(Math.round(from + (to - from) * (1 - (1 - k) ** 3))); if (k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  };
  const show = (r, spin) => {
    root.querySelectorAll('.vz-c').forEach(b => b.setAttribute('aria-pressed', b.dataset.id === r.id));
    open.style.setProperty('--el', r.tier_type > 1 ? TIERS[r.tier_type] : '#e8c46a');
    const put = () => coin.querySelectorAll('.vz-face img').forEach(i => { i.src = img(r.icon); });
    // Una moneta nuova arriva girando su se stessa; a metà giro cambia faccia.
    if (spin && !calm.matches && coin.animate) {
      coin.parentElement.animate([{ transform: 'rotateY(0) scale(1)' }, { transform: 'rotateY(540deg) scale(.86)', offset: .5 }, { transform: 'rotateY(1080deg) scale(1)' }], { duration: 900, easing: 'cubic-bezier(.4,0,.2,1)' });
      setTimeout(put, 300);
    } else put();
    const n = have.get(r.name);
    say.innerHTML = `<p class="vz-kind">${esc(r.type_name)}${r.tier_name && r.tier_type > 1 ? ` · ${esc(r.tier_name)}` : ''}</p><h1>${esc(r.name)}</h1>
      <p>${esc(r.description || 'Nessuna descrizione nel manifest.')}</p>
      <div class="vz-have ${n == null ? 'none' : ''}">${n == null ? `<b>${me ? 'Non ne hai' : 'Accedi per vedere quante ne hai'}</b>` : '<b>0</b> nel tuo portafoglio'}</div>
      <a class="vz-go" href="${defLink(T, r.id)}">Apri la scheda ${ARROW}</a>`;
    if (n != null) count(say.querySelector('.vz-have b'), n);
  };
  root.querySelector('.vz-tray').onclick = (e) => { const b = e.target.closest('.vz-c'); if (b) { show(byId.get(b.dataset.id), true); if (open.getBoundingClientRect().bottom < 200) open.scrollIntoView({ behavior: calm.matches ? 'instant' : 'smooth' }); } };
  const wallet = root.querySelector('.vz-wallet');
  if (wallet) wallet.onclick = (e) => { const b = e.target.closest('button'); const r = b && all.find(x => x.name === b.dataset.name); if (r) show(r, true); };
  show(first, false);
}

// ---------- la Bacheca ----------
// Le taglie per chi le dà: le famiglie più grandi hanno una voce loro, le altre finiscono insieme.
const FAMILY = [
  ['Avanguardia', /Torre|Avanguardia/i], ['Crogiolo', /Crogiolo/i], ['Prove di Osiride', /Prove/i], ['Armaioli', /armaioli|fonderie/i],
  ['Sfide', /Sfide/i], ['Cavallo stellare', /Cavallo stellare/i], ['Carte', /Carte/i], ['Sintesi di armatura', /sintesi/i],
  ['Giornaliere', /giornaliera/i], ['Settimanali', /settimanal/i], ['Ripetibili', /ripetibile/i],
];
const familyOf = (t) => FAMILY.find(([, re]) => re.test(t || ''))?.[0] || 'Altre taglie';

export async function viewBoard(params, { $app, api, esc, img, fmt, defLink, TIERS, profile, stale }) {
  const [quests, bounties, cons, arts, me] = await Promise.all([...['missioni', 'taglie', 'consumabili', 'artefatti'].map(t => api(`section/altro?tab=${t}&limit=600`)), profile ? profile().catch(() => null) : null]);
  if (stale()) return;
  // Le varianti dello stesso artefatto: ne resta una, quella con la foto.
  arts.rows = [...arts.rows].sort((a, b) => !!b.image - !!a.image).filter((a, i, l) => l.findIndex(x => x.name === a.name) === i);
  const shots = arts.rows.filter(a => a.image);
  const fams = [...bounties.rows.reduce((m, b) => { const f = familyOf(b.type_name); if (!m.has(f)) m.set(f, []); m.get(f).push(b); return m; }, new Map())]
    .sort((a, b) => (a[0] === 'Altre taglie') - (b[0] === 'Altre taglie') || b[1].length - a[1].length);
  // Quello che hai addosso ora, personaggio per personaggio.
  const chars = (me?.characters || []).map(c => ({ ...c, active: [...(c.bounties || []), ...(c.quests || []).filter(q => q.objectives?.length)] }));
  const busy = chars.reduce((n, c) => n + c.active.length, 0);
  const mine = chars.length ? `<div class="bq-chars" role="group" aria-label="Personaggio">${chars.map((c, i) => `<button type="button" data-c="${i}" aria-pressed="${!i}" style="background-image:url('${esc(img(c.emblem))}')"><b>${esc(c.className)}</b><small>${c.active.length}</small></button>`).join('')}</div><div class="bq-active" aria-live="polite"></div>` : '';
  const doors = [...(busy ? [['bq-attive', 'In corso', { total: busy, rows: [chars.find(c => c.active.length).active[0]] }]] : []), ['bq-taglie', 'Taglie', bounties], ['bq-missioni', 'Imprese', quests], ['bq-artefatti', 'Artefatti', arts], ['bq-consumabili', 'Consumabili', cons]];
  const tint = (r) => TIERS[r.tier_type] && r.tier_type > 1 ? TIERS[r.tier_type] : '#8a99ad';
  const head = (h, p, tab) => `<header class="lk-h"><h2>${h}</h2><p>${p}</p><a href="#/s/altro?tab=${tab}">Vedi l’elenco</a></header>`;
  $app.innerHTML = `<div class="bq">
    <section class="bq-open">
      <div class="bq-art" aria-hidden="true">${shots.map((a, i) => `<img src="${img(a.image)}" alt="" ${i ? 'loading="lazy"' : 'class="on"'}>`).join('')}</div>
      ${shots.length ? `<p class="bq-now">Sullo sfondo<b><a href="${defLink(T, shots[0].id)}">${esc(shots[0].name)}</a></b></p>` : ''}
      <h1>Missioni e taglie</h1>
      <p>Il lavoro di ogni giorno di un Guardiano: chi te lo chiede, cosa ti serve per farlo e cosa porti a casa.</p>
      <nav class="bq-doors" aria-label="Sezioni">${doors.map(([id, name, d]) => `<a href="#${id}" data-to="${id}">${d.rows[0]?.icon ? `<img src="${img(d.rows[0].icon)}" alt="">` : ''}<b>${name}</b><small>${fmt(d.total)}</small></a>`).join('')}</nav>
    </section>
    ${mine ? `<section class="bq-room" id="bq-attive">${head('In corso', `Le taglie e le imprese che hai addosso ora${me.demo ? ' (profilo di prova)' : ''}.`, 'taglie')}<div class="bq-mine">${mine}</div></section>` : ''}
    <section class="bq-room" id="bq-taglie">${head('Taglie', 'Scegli chi te le dà: la bacheca cambia con lui.', 'taglie')}
      <div class="bq-board"><nav class="bq-who" aria-label="Chi dà le taglie">${fams.map(([f, list], i) => `<button type="button" data-f="${esc(f)}" aria-pressed="${!i}">${esc(f)}<small>${list.length}</small></button>`).join('')}</nav>
        <div class="bq-grid" aria-live="polite"></div></div></section>
    <section class="bq-room" id="bq-missioni">${head('Imprese', 'Le missioni lunghe, quelle che si portano avanti per settimane.', 'missioni')}
      <div class="bq-quests">${[...quests.rows].sort((a, b) => b.tier_type - a.tier_type).map(q => `<a class="bq-q" href="${defLink(T, q.id)}" style="--t:${tint(q)}">${q.icon ? `<img loading="lazy" src="${img(q.icon)}" alt="">` : '<span></span>'}<b>${esc(q.name)}</b><small>${esc(q.tier_name || 'Impresa')}</small></a>`).join('')}</div></section>
    <section class="bq-room" id="bq-artefatti">${head('Artefatti stagionali', 'Uno per stagione: ognuno ha cambiato le regole per qualche mese.', 'artefatti')}
      <div class="bq-arts">${arts.rows.map(a => `<a href="${defLink(T, a.id)}"><img loading="lazy" src="${img(a.image || a.icon)}" data-icon="${esc(img(a.icon))}" alt=""><b>${esc(a.name)}</b></a>`).join('')}</div></section>
    <section class="bq-room" id="bq-consumabili">${head('Consumabili', 'Si usano una volta: chiavi, potenziamenti, inviti.', 'consumabili')}
      <div class="bq-cons">${cons.rows.map(c => `<a href="${defLink(T, c.id)}"><img loading="lazy" src="${img(c.icon)}" alt=""><span><b>${esc(c.name)}</b><small>${esc((c.description || c.type_name || '').split('\n')[0])}</small></span></a>`).join('')}</div></section>
  </div>`;

  const root = $app.querySelector('.bq'), grid = root.querySelector('.bq-grid');
  // Foto che non arrivano: negli artefatti si usa l'icona, sullo sfondo si salta.
  root.querySelectorAll('.bq-arts img').forEach(i => { i.onerror = () => { i.onerror = null; i.src = i.dataset.icon; i.classList.add('ic'); }; });
  root.querySelectorAll('.bq-art img').forEach(i => { i.onerror = () => i.classList.add('bad'); });
  const pin = (f) => {
    const list = fams.find(x => x[0] === f)?.[1] || [];
    root.querySelectorAll('.bq-who button').forEach(b => b.setAttribute('aria-pressed', b.dataset.f === f));
    grid.innerHTML = list.slice(0, 24).map((b, i) => `<a class="bq-t" href="${defLink(T, b.id)}" style="--i:${i}"><span class="ic"><img loading="lazy" src="${img(b.icon)}" alt=""></span><span><b>${esc(b.name)}</b><p>${esc(b.description || b.type_name || '')}</p></span></a>`).join('')
      + (list.length > 24 ? `<a class="bq-more" href="#/s/altro?tab=taglie">Altre ${list.length - 24} nell’elenco</a>` : '');
  };
  root.querySelector('.bq-who').onclick = (e) => { const b = e.target.closest('button'); if (b) pin(b.dataset.f); };
  root.querySelector('.bq-doors').onclick = (e) => { const a = e.target.closest('a'); if (!a) return; e.preventDefault(); root.querySelector(`#${a.dataset.to}`).scrollIntoView({ behavior: calm.matches ? 'instant' : 'smooth' }); };
  if (fams.length) pin(fams[0][0]);

  // In corso: un anello d'oro per taglia che si riempie con gli obiettivi; quelle finite sono da consegnare.
  const active = root.querySelector('.bq-active');
  const left = (when) => {
    const h = Math.round((new Date(when) - Date.now()) / 36e5);
    return h <= 0 ? 'scaduta' : h < 24 ? `scade fra ${h} ${h === 1 ? 'ora' : 'ore'}` : `scade fra ${Math.round(h / 24)} giorni`;
  };
  const wear = (i) => {
    const c = chars[i];
    root.querySelectorAll('.bq-chars button').forEach(b => b.setAttribute('aria-pressed', b.dataset.c === String(i)));
    if (!c.active.length) { active.innerHTML = `<p class="bq-none">${esc(c.className)} non ha taglie addosso.</p>`; return; }
    active.innerHTML = c.active.map((t, n) => {
      const obs = t.objectives || [], done = obs.length && obs.every(o => o.complete);
      const p = obs.length ? Math.round(obs.reduce((s, o) => s + Math.min(1, o.total ? o.progress / o.total : +o.complete), 0) / obs.length * 100) : 0;
      return `<a class="bq-a ${done ? 'done' : ''}" href="${defLink(T, t.hash)}" style="--i:${n}" data-p="${p}">
        <span class="bq-ring"><img src="${img(t.icon)}" alt=""></span>
        <span><b>${esc(t.name)}</b><small>${esc(t.type || '')}${done ? ' · <em>Pronta da consegnare</em>' : t.expires ? ` · ${left(t.expires)}` : ''}</small>
          <span class="bq-ob">${obs.map(o => `<div class="${o.complete ? 'ok' : ''}"><span>${esc((o.label || 'Obiettivo').replace(/\[[^\]]+\]\s*/g, '') || 'Obiettivo')}</span><span>${o.percent ? `${o.progress}%` : `${fmt(o.progress)}/${fmt(o.total)}`}</span><i style="--w:${o.total ? Math.min(100, o.progress / o.total * 100) : o.complete ? 100 : 0}%"></i></div>`).join('')}</span></span></a>`;
    }).join('');
    // Gli anelli partono vuoti e si riempiono.
    requestAnimationFrame(() => active.querySelectorAll('.bq-a').forEach(a => { const to = +a.dataset.p; if (calm.matches) return a.style.setProperty('--p', to);
      const t0 = performance.now(); const step = (now) => { const k = Math.min(1, (now - t0) / 900); a.style.setProperty('--p', to * (1 - (1 - k) ** 3)); if (k < 1) requestAnimationFrame(step); }; requestAnimationFrame(step); }));
  };
  if (active) { root.querySelector('.bq-chars').onclick = (e) => { const b = e.target.closest('button'); if (b) wear(+b.dataset.c); }; wear(Math.max(0, chars.findIndex(c => c.active.length))); }

  // Lo sfondo passa da un artefatto all'altro, finché la pagina è aperta.
  const pics = [...root.querySelectorAll('.bq-art img')], now = root.querySelector('.bq-now');
  if (pics.length > 1 && !calm.matches) {
    let at = 0;
    const timer = setInterval(() => {
      if (!root.isConnected) return clearInterval(timer);
      pics[at].classList.remove('on'); do at = (at + 1) % pics.length; while (pics[at].classList.contains('bad') && pics.some(p => !p.classList.contains('bad'))); pics[at].classList.add('on');
      if (now) now.innerHTML = `Sullo sfondo<b><a href="${defLink(T, shots[at].id)}">${esc(shots[at].name)}</a></b>`;
    }, 6000);
  }
}
