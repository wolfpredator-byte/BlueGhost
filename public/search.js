// Ricerca (#/search): si scrive in grande, i risultati cambiano a ogni lettera e quello scelto riempie lo schermo.
// Frecce per scorrere, Invio per aprire. L'elenco per tabelle del manifest resta in app.js (modalità sviluppatore).

const MAX = 500, FEW = 5, RECENT = 'bg-recent-search';
// Gruppi nell'ordine in cui servono a chi gioca. La prima regola che accetta la voce vince.
const has = (...t) => (r) => t.includes(r.tbl.replace(/^Destiny|Definition$/g, ''));
const GROUPS = [
  ['armi', 'Armi', (r) => r.sec === 'armi' || r.item_type === 3],
  ['armature', 'Armature', (r) => r.sec === 'armature' || r.item_type === 2 || has('EquipableItemSet')(r)],
  ['sottoclassi', 'Sottoclassi', (r) => r.sec === 'sottoclassi'],
  ['attivita', 'Attività', has('Activity', 'Milestone', 'ActivityModifier')],
  ['estetica', 'Estetica', (r) => r.sec === 'estetica'],
  ['oggetti', 'Oggetti', (r) => r.sec === 'altro' || r.sec === 'valute'],
  ['mod', 'Perk e mod', has('InventoryItem', 'SandboxPerk')],
  ['trionfi', 'Trionfi e titoli', has('Record', 'PresentationNode')],
  ['lore', 'Lore', has('Lore')],
  ['mondo', 'Venditori e luoghi', has('Vendor', 'Destination', 'Place', 'Faction')],
  ['altre', 'Altre voci', () => true],
];
const low = (s) => String(s || '').toLowerCase();
const nameOf = (r) => r.base_name || r.name;

const recent = () => { try { return JSON.parse(localStorage.getItem(RECENT)) || []; } catch { return []; } };
const remember = (q) => { if (q.length > 1) localStorage.setItem(RECENT, JSON.stringify([q, ...recent().filter(x => low(x) !== low(q))].slice(0, 6))); };

// Una voce per nome e tipo dentro ogni gruppo; collezionabili e traguardi doppioni di un oggetto o di un'attività spariscono.
function group(rows) {
  const items = new Set(rows.filter(has('InventoryItem')).map(r => low(r.name))), acts = new Set(rows.filter(has('Activity')).map(r => low(nameOf(r)))), out = new Map(GROUPS.map(([id]) => [id, new Map()]));
  for (const r of rows) {
    if (has('Collectible')(r) && items.has(low(r.name)) || has('Milestone')(r) && acts.has(low(nameOf(r)))) continue;
    const g = out.get(GROUPS.find(([, , test]) => test(r))[0]), key = `${low(nameOf(r))}|${r.type_name || ''}`, old = g.get(key);
    if (old) { old.n++; if (!old.image && r.image) Object.assign(old, r, { n: old.n }); } else g.set(key, { ...r, n: 1 });
  }
  // Copie interne di armi e armature (stesso nome e tipo): basta la voce vera.
  for (const key of out.get('mod').keys()) if (out.get('armi').has(key) || out.get('armature').has(key)) out.get('mod').delete(key);
  return GROUPS.map(([id, label]) => ({ id, label, rows: [...out.get(id).values()] })).filter(g => g.rows.length);
}

// La voce da mostrare per prima: il nome più vicino a quello scritto, a parità quella con un'immagine grande.
function best(groups, q) {
  const all = groups.flatMap(g => g.rows), want = low(q);
  const score = (r) => (low(nameOf(r)) === want ? 0 : low(nameOf(r)).startsWith(want) ? 2 : 4) + (r.image ? 0 : 3) + (r.sec === 'altro' ? 4 : 0); // taglie e pacchetti per ultimi
  return all.reduce((a, r) => (!a || score(r) < score(a) ? r : a), null);
}

export async function viewSearchPage(params, ctx) {
  const { $app, api, esc, img, fmt, defLink, tableInfo, ARROW, ITEM_TBL, AMMO, DEV, stale } = ctx;
  let q = (params.get('q') || '').trim(), only = '', open = new Set(), groups = [], total = 0, seq = 0, timer = 0, shown = '', current = null;

  $app.innerHTML = `<div class="sr">
    <div class="sr-scene"><div class="sr-art" aria-hidden="true"></div><div class="sr-info"></div></div>
    <div class="sr-side">
      <form class="sr-form" autocomplete="off" role="search"><input id="bigSearch" type="search" name="q" value="${esc(q)}" placeholder="Cosa cerchi?" aria-label="Cerca nel database" spellcheck="false" enterkeyhint="go"></form>
      <p class="sr-say" role="status"></p>
      <div class="sr-tabs"></div>
      <div class="sr-list"></div>
    </div></div>`;
  const $ = (s) => $app.querySelector(s), input = $('#bigSearch'), art = $('.sr-art'), info = $('.sr-info'), list = $('.sr-list'), tabs = $('.sr-tabs'), say = $('.sr-say');

  const sub = (r) => [r.type_name || (r.tbl === ITEM_TBL ? '' : tableInfo(r.tbl).label), r.tier_name].filter(Boolean).join(', ');
  const mark = (name) => {
    const words = q.split(/\s+/).filter(Boolean).map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    return words.length ? String(name).split(new RegExp(`(${words.join('|')})`, 'gi')).map((t, i) => i % 2 ? `<mark>${esc(t)}</mark>` : esc(t)).join('') : esc(name);
  };
  const row = (r) => `<a class="sr-row" href="${defLink(r.tbl, r.id)}" data-key="${r.tbl}/${r.id}">${r.icon ? `<img src="${img(r.icon)}" alt="" loading="lazy">` : `<i aria-hidden="true">${esc((nameOf(r) || '').replace(/[^\p{L}\p{N}]/gu, '').slice(0, 1).toUpperCase())}</i>`}
    <span><b>${mark(nameOf(r) || r.id)}</b><small>${r.name_en ? `${esc(r.name_en)}${sub(r) ? ' · ' : ''}` : ''}${esc(sub(r))}${r.n > 1 ? `${sub(r) ? ', ' : ''}${r.n} versioni` : ''}</small></span></a>`;

  // ---------- dati chiave ----------
  const clean = (t) => String(t || '').replace(/\[[^\]]+\]\s*/g, '').trim();
  const fact = (label, title, text = '', icon = '') => `<div class="sr-fact"><dt>${label}</dt><dd>${icon ? `<img src="${img(icon)}" alt="">` : ''}<span><b>${esc(title)}</b>${text ? `<small>${esc(text)}</small>` : ''}</span></dd></div>`;
  // Elemento e munizioni, perk principale (o bonus del set), provenienza. Per attività e trionfi, le ricompense.
  function readFacts(r, d) {
    const it = d.item, out = [], kind = [];
    if (it?.damageType?.name) kind.push(`<span class="sr-el">${it.damageType.icon ? `<img src="${img(it.damageType.icon)}" alt="">` : ''}${esc(it.damageType.name)}</span>`);
    const ammo = AMMO[d.def?.equippingBlock?.ammoType];
    if (ammo) kind.push(`<span>Munizioni ${esc(ammo.toLowerCase())}</span>`);
    if (it && (r.item_type === 3 || r.item_type === 2)) {
      const perk = it.sockets.flatMap(c => c.sockets).map(s => s.plugs?.[0]).filter(p => p?.name && /^Intrinseca/.test(p.type || '')).at(-1), set = it.set?.perks?.find(p => p.name);
      if (perk) out.push(fact(r.tier_type === 6 ? 'Perk esotico' : r.item_type === 3 ? 'Telaio' : 'Perk principale', perk.name, clean(perk.description), perk.icon));
      else if (set) out.push(fact(`Bonus del set, ${set.count} pezzi`, set.name, clean(set.description), set.icon));
    }
    const from = clean(it?.collectible?.source).replace(/^Fonte:\s*/i, '').replace(/\.$/, '');
    if (from) { const [head, ...rest] = from.split(/;\s*/), up = (t) => t.charAt(0).toUpperCase() + t.slice(1); out.push(fact('Dove si ottiene', up(head), up(rest.join('; ')))); }
    const gifts = [...new Map((d.activity?.rewards || d.record?.rewards || []).filter(g => g.name).map(g => [g.name, g])).values()];
    if (gifts.length) out.push(fact(gifts.length > 1 ? 'Ricompense' : 'Ricompensa', gifts[0].name, gifts.length > 1 ? `e ${gifts.slice(1, 3).map(g => g.name).join(', ')}${gifts.length > 3 ? ` e altre ${gifts.length - 3}` : ''}` : '', gifts[0].icon));
    return { kind: kind.join(''), facts: out.join('') };
  }
  const known = new Map();
  const factsOf = (r) => {
    const key = `${r.tbl}/${r.id}`;
    if (!known.has(key)) known.set(key, api(`def/${key}`).then(d => readFacts(r, d)).catch(() => { known.delete(key); return {}; }));
    return known.get(key);
  };
  const wait = (ms) => new Promise(ok => setTimeout(ok, ms));
  const tell = (r, { kind = '', facts = '' } = {}) => {
    info.innerHTML = r ? `<h2>${esc(nameOf(r) || r.id)}</h2>${sub(r) || kind ? `<p class="sr-type">${sub(r) ? `<span>${esc(sub(r))}</span>` : ''}${kind}</p>` : ''}${r.description ? `<p class="sr-desc">${esc(clean(r.description))}</p>` : ''}${facts ? `<dl class="sr-facts">${facts}</dl>` : ''}<a class="sr-go" href="${defLink(r.tbl, r.id)}">Apri la scheda ${ARROW}</a>` : '';
  };
  // Il testo cambia tutto insieme quando i dati sono pronti; se tardano, prima il nome e poi il resto.
  async function describe(r, key) {
    if (!r) return tell(null);
    if (!known.has(key)) await wait(60); // passando in fretta sulle righe non si chiede ogni voce
    if (shown !== key) return;
    const ready = factsOf(r), first = await Promise.race([ready, wait(240)]);
    if (shown !== key) return;
    tell(r, first);
    if (!first) { const late = await ready; if (shown === key) tell(r, late); }
  }

  // ---------- scena ----------
  const byKey = new Map();
  const show = (r) => {
    const key = r ? `${r.tbl}/${r.id}` : '';
    list.querySelectorAll('.sr-row').forEach(a => a.classList.toggle('on', a.dataset.key === key));
    if (key === shown) return;
    shown = key;
    current = r;
    describe(r, key);
    const old = [...art.children], layer = document.createElement('div'), src = r && (r.image || r.icon);
    layer.className = r?.image ? 'shot' : 'glyph';
    const swap = () => {
      if (shown !== key) return;
      art.append(layer); layer.offsetWidth; layer.classList.add('on');
      old.forEach(o => { o.classList.remove('on'); setTimeout(() => o.remove(), 600); });
    };
    if (!src) return swap();
    const load = (path, small) => {
      const pic = new Image();
      pic.alt = '';
      pic.onload = () => { layer.className = small ? 'glyph' : 'shot'; layer.replaceChildren(...(small ? [Object.assign(pic.cloneNode(), { className: 'back' })] : []), pic); swap(); };
      // Alcune immagini vecchie non esistono più sui server di Bungie: si passa all'icona, poi al solo cielo.
      pic.onerror = () => { if (!small && r.icon) load(r.icon, true); else swap(); };
      pic.src = img(path);
    };
    load(src, !r.image);
  };

  // ---------- elenco ----------
  const section = (g) => {
    const all = only === g.id || open.has(g.id) || g.rows.length <= FEW + 1, rows = all ? g.rows : g.rows.slice(0, FEW);
    return `<section><h2>${g.label}</h2>${rows.map(row).join('')}${all ? '' : `<button type="button" class="sr-more" data-more="${g.id}">Mostra tutte le ${fmt(g.rows.length)} voci</button>`}</section>`;
  };
  const draw = () => {
    const seen = groups.filter(g => !only || g.id === only);
    list.innerHTML = seen.map(section).join('');
    tabs.innerHTML = groups.length > 1 && q ? [{ id: '', label: 'Tutto' }, ...groups].map(g => `<button type="button" data-only="${g.id}" aria-pressed="${g.id === only}">${g.label}${g.rows ? ` <small>${fmt(g.rows.length)}</small>` : ''}</button>`).join('') : '';
    byKey.clear();
    groups.forEach(g => g.rows.forEach(r => byKey.set(`${r.tbl}/${r.id}`, r)));
  };
  const find = async (text) => { const r = await api(`search?${new URLSearchParams({ q: text, limit: MAX })}`); return r; };

  async function welcome() {
    const [t, exo] = await Promise.all([api('today').catch(() => ({})), api('section/armi?tab=armi&tier=6').catch(() => ({ rows: [] }))]);
    const raids = (t.raids || []).filter(r => r.featured).map(r => ({ ...r, tbl: 'DestinyActivityDefinition', id: r.activity, type_name: 'Incursione con sfida', n: 1 }));
    const guns = exo.rows.filter(r => r.image).sort(() => Math.random() - .5).slice(0, 5).map(r => ({ ...r, n: 1 }));
    return [{ id: 'sett', label: 'Questa settimana', rows: raids }, { id: 'caso', label: 'Esotiche pescate a caso', rows: guns }].filter(g => g.rows.length);
  }

  async function run() {
    const me = ++seq, text = q;
    let next, note = '', count = 0;
    if (!text) next = await welcome();
    else {
      const r = await find(text);
      next = group(r.rows); count = r.total;
      // Niente? Si accorcia la parola: un errore verso la fine non deve lasciare la pagina vuota.
      for (const part of [.75, .5]) {
        if (next.length || me !== seq) break;
        const less = text.slice(0, Math.max(3, Math.ceil(text.length * part)));
        if (less.length < text.length) { next = group((await find(less)).rows); if (next.length) note = `Nessun risultato per “${text}”. Forse cercavi una di queste voci.`; }
      }
    }
    if (me !== seq || stale() || !input.isConnected) return;
    groups = next; total = count; open = new Set();
    if (!groups.some(g => g.id === only)) only = '';
    const n = groups.reduce((s, g) => s + g.rows.length, 0);
    say.textContent = !text ? '' : note || (!n ? `Nessun risultato per “${text}”. Prova con una parola più corta.`
      : total > MAX ? `${fmt(total)} risultati: ecco i più vicini. Aggiungi una parola per restringere.` : n === 1 ? 'Un risultato' : `${fmt(n)} risultati`);
    draw();
    const last = !text && recent();
    if (last?.length) list.insertAdjacentHTML('afterbegin', `<section class="sr-recent"><h2>Le tue ultime ricerche</h2>${last.map(x => `<button type="button" data-q="${esc(x)}">${esc(x)}</button>`).join('')}</section>`);
    shown = null;
    show(text ? best(groups, text) : groups[0]?.rows[0]);
  }
  const set = (text, now) => {
    q = text.trim();
    // L'indirizzo segue quello che si scrive, senza riempire la cronologia.
    history.replaceState(null, '', `#/search${q ? `?q=${encodeURIComponent(q)}` : ''}`);
    document.querySelector('#topSearch input').value = q;
    clearTimeout(timer);
    timer = setTimeout(() => { timer = 0; run().catch(fail); }, now ? 0 : 180);
  };
  const fail = (e) => { say.textContent = `La ricerca non ha risposto: ${e.message}`; };

  // ---------- interazioni ----------
  input.oninput = () => set(input.value);
  $('.sr-form').onsubmit = (e) => {
    e.preventDefault();
    if (timer || !q || !current) return set(input.value, true);
    remember(q); location.hash = defLink(current.tbl, current.id);
  };
  const pick = (e) => { const a = e.target.closest?.('.sr-row'); if (a) show(byKey.get(a.dataset.key)); };
  list.addEventListener('pointerover', (e) => { if (e.pointerType !== 'touch') pick(e); });
  list.addEventListener('focusin', pick);
  $('.sr').addEventListener('click', (e) => {
    const b = e.target.closest('button, a');
    if (!b) return;
    if (b.matches('a')) { if (q) remember(q); return; }
    if (b.dataset.q) { input.value = b.dataset.q; set(b.dataset.q, true); input.focus(); }
    if (b.dataset.more) { const at = list.querySelectorAll('.sr-row').length && b.previousElementSibling.dataset.key; open.add(b.dataset.more); draw(); list.querySelector(`[data-key="${at}"]`)?.nextElementSibling?.focus({ preventScroll: true }); }
    if ('only' in b.dataset) { only = b.dataset.only; draw(); tabs.querySelector('[aria-pressed=true]')?.focus({ preventScroll: true }); show(only ? groups.find(g => g.id === only).rows[0] : best(groups, q)); }
  });
  $('.sr-side').addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const rows = [...list.querySelectorAll('.sr-row')], i = rows.indexOf(document.activeElement);
    if (!rows.length) return;
    e.preventDefault();
    const to = i + (e.key === 'ArrowDown' ? 1 : -1);
    if (to < 0) { input.focus(); scrollTo({ top: 0 }); } else rows[Math.min(to, rows.length - 1)].focus();
  });

  document.querySelector('#topSearch input').value = q;
  if (DEV && q) say.insertAdjacentHTML('afterend', `<p class="sr-dev"><a href="#/search?q=${encodeURIComponent(q)}&vista=tabelle">Cerca per tabella del manifest</a></p>`);
  if (!q && matchMedia('(hover: hover)').matches) input.focus({ preventScroll: true });
  await run();
}
