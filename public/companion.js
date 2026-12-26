// Companion (#/me/companion): da tenere aperto mentre si gioca. A sinistra i loadout da equipaggiare, a destra quello che si è appena ottenuto.
import { gradeBadge, gradeWhy, GRADE_LABEL } from './roll-grade.js';
import { fromQuery } from './loadout.js';

const STATS = ['Armi', 'Salute', 'Classe', 'Granata', 'Super', 'Corpo a corpo'], MODE = { pve: 'PvE', pvp: 'PvP' };
const EVERY = 15e3, IDLE = 60e3; // ogni quanto si chiede a Bungie: più di rado se non si gioca da un po'
const HIDE = 'bg-companion-nascosti', SEEN = 'bg-companion-visti', SOUND = 'bg-companion-suono', VOICE = 'bg-companion-voce';
const read = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k, v) => { try { localStorage.setItem(k, v); } catch { /* memoria del browser piena o bloccata */ } };
const pad = (id) => String(id || '').padStart(20, '0');
const clock = (t) => new Date(t).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

// Nelle schede nascoste il browser rallenta i timer della pagina, ma non quelli di un worker.
function ticker(fn) {
  try {
    const url = URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 1000)'], { type: 'text/javascript' })), w = new Worker(url);
    URL.revokeObjectURL(url);
    w.onmessage = fn;
    return () => w.terminate();
  } catch { const t = setInterval(fn, 1000); return () => clearInterval(t); }
}

// Due suoni fatti dal browser: tre note che salgono per un pezzo da tenere, una nota bassa per uno da guardare.
let audio = null;
function play(kind) {
  try {
    audio ||= new AudioContext();
    if (audio.state !== 'running') return;
    (kind === 'good' ? [523, 659, 988] : [392]).forEach((hz, i) => {
      const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + i * .13;
      o.type = 'triangle'; o.frequency.value = hz;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.3, t + .02); g.gain.exponentialRampToValueAtTime(.001, t + .5);
      o.connect(g).connect(audio.destination); o.start(t); o.stop(t + .55);
    });
  } catch { /* senza audio */ }
}

// Il verdetto in parole.
export function say(w) {
  const v = w.verdict, gun = w.itemType === 3, than = v.than;
  const other = than && (than.name === w.name ? 'un\'altra copia che hai' : than.name) + (than.total ? ` (totale ${than.total})` : '');
  const grade = than?.grade && v.mode ? than.grade[v.mode] : than?.grade?.g;
  if (v.is === 'first') return gun ? 'È la tua prima copia' : 'Combinazione che non avevi';
  if (v.is === 'none') return gun ? (than ? 'Senza voto: ne hai già un\'altra copia' : 'Senza voto: è la tua prima copia') : 'Statistiche non ancora disponibili';
  if (v.is === 'better') return gun ? `Meglio della tua in ${MODE[v.mode]}${grade ? ` (era ${grade})` : ''}` : v.over === 1 ? 'Sostituisce un pezzo che hai' : `Sostituisce ${v.over} pezzi che hai`;
  if (v.is === 'same') return gun ? (w.tierType === 6 ? 'Esotica che hai già' : `Alla pari con la tua${v.mode ? ` in ${MODE[v.mode]}` : ''}`) : `Simile a ${other}`;
  return gun ? `Ne hai già una migliore${grade ? ` (${grade} in ${MODE[v.mode]})` : ''}` : `Superata da ${other}`;
}

export function viewCompanion(p, first, { $app, esc, img, defLink, api, post, send, builds, equipFlow, armorArrived, who }) {
  let c = p.characters[0], items = first.items, version = first.v, place = first.place, next = Date.now() + EVERY, busy = false, fails = 0, checked = Date.now();
  const key = `${SEEN}:${who}`, fresh = new Map(), mine = new Map(); // fresh: id -> quando è arrivato; mine: decisioni prese qui, finché Bungie non si aggiorna
  let seen = read(key);
  const away = new Set(seen ? items.filter(w => pad(w.instanceId) > pad(seen)).map(w => w.instanceId) : []);
  const mark = () => { const top = items.reduce((a, w) => pad(w.instanceId) > pad(a) ? w.instanceId : a, seen || ''); if (top !== seen) write(key, seen = top); };
  mark();

  $app.innerHTML = `<div class="vx cm">
    <header class="vx-head"><div><p class="vx-eye">${esc(p.name || 'Il tuo Guardiano')}</p><h1>Companion</h1></div>
      <div class="vx-headr">${p.demo ? '<p class="vx-sum"><span class="vx-demo">profilo di prova</span></p>' : ''}
        <nav class="vx-nav"><a href="#/me">Personaggi</a><a href="#/me/companion" class="on">Companion</a><a href="#/me/deposito">Tutti gli oggetti</a><a href="#/me/pulizia">Pulizia</a><a href="#/dotazioni">Dotazioni</a></nav></div></header>
    <div class="cm-cols">
      <section class="cm-left"><h2>Loadout</h2><div class="cm-lo"></div></section>
      <section class="cm-right"><div class="cm-wait" aria-live="polite"></div><div class="cm-top"><h2>Appena ottenuto</h2><div class="cm-set">
          <button type="button" class="vx-chip" data-sound></button><button type="button" class="vx-chip" data-voice></button></div></div>
        <p class="cm-st"><i class="cm-dot"></i><span data-st></span></p><p class="cm-say" aria-live="polite"></p><ul class="cm-list"></ul><p class="cm-more"></p>
        <h2 class="cm-h">Ti conviene</h2><div class="cm-adv"><p class="cm-none">Guardo cosa vendono i venditori e cosa danno le attività…</p></div></section>
    </div></div>`;
  const root = $app.querySelector('.cm'), $ = (s) => root.querySelector(s);

  // ---------- loadout ----------
  const drawLoadouts = () => {
    const games = (c?.loadouts || []).filter(l => l.items.length), own = builds.map(b => ({ ...b, f: fromQuery(b) })).filter(b => b.f.cls === c?.classType);
    const line = (attr, badge, name, info) => `<li ${attr}><div class="cm-lr">${badge}<span><b>${esc(name)}</b>${info ? `<small>${esc(info)}</small>` : ''}</span><button type="button" class="vx-chip" data-use aria-label="${esc(`Usa ${name}`)}">Usa</button></div><div class="cm-out"></div></li>`;
    $('.cm-lo').innerHTML = `<div class="vx-chips">${p.characters.map((x, i) => `<button type="button" class="vx-chip${x === c ? ' on' : ''}" data-c="${i}" aria-pressed="${x === c}">${esc(x.className)}</button>`).join('')}</div>
      <h3>In gioco</h3>${games.length ? `<ul>${games.map(g => line(`data-g="${g.index}"`, `<span class="lo-b"${g.color ? ` style="background-image:url('${img(g.color)}')"` : ''}>${g.icon ? `<img src="${img(g.icon)}" alt="">` : g.index + 1}</span>`, g.name, `Slot ${g.index + 1}`)).join('')}</ul>` : '<p class="cm-none">Nessuna dotazione salvata in gioco per questo personaggio.</p>'}
      <h3>Del sito</h3>${own.length ? `<ul>${own.map(b => line(`data-b="${esc(b.id)}"`, '', b.name, b.info)).join('')}</ul>` : '<p class="cm-none">Nessuna build salvata per questa classe. <a href="#/b"><u>Creane una nel builder</u></a></p>'}`;
    $('.cm-lo').querySelectorAll('[data-c]').forEach(b => b.onclick = () => { c = p.characters[b.dataset.c]; drawLoadouts(); });
    $('.cm-lo').querySelectorAll('li').forEach(li => li.querySelector('[data-use]').onclick = () => {
      const out = li.querySelector('.cm-out'), b = own.find(x => x.id === li.dataset.b);
      $('.cm-lo').querySelectorAll('.cm-out').forEach(o => { if (o !== out && !o.querySelector('[data-run]:disabled')) o.innerHTML = ''; });
      const request = b ? { character: c.id, items: b.f.ids, ...b.f.request } : { character: c.id, loadout: Number(li.dataset.g) };
      if (place?.character === c.id && !place.free) askWait(out, { request, name: li.querySelector('b').textContent, who: c.className });
      else equipFlow(out, request, { same: 'Hai già addosso tutto.' });
    });
  };

  // ---------- loadout in attesa ----------
  // Durante un'attività Bungie non lascia equipaggiare da fuori: il cambio si tiene qui e parte appena il personaggio torna in orbita.
  // Vive solo finché la pagina è aperta, e per due ore al massimo.
  let wait = null, waitSay = '';
  const drawWait = () => {
    $('.cm-wait').innerHTML = wait ? `<p><b>${wait.busy ? 'Sto equipaggiando' : 'In attesa'}: ${esc(wait.name)}</b> su ${esc(wait.who)}. ${wait.busy ? '' : `${wait.tries ? 'Il gioco non lo permette ancora, riprovo tra poco.' : 'Parte appena torni in orbita o in uno spazio sociale: tieni aperta questa pagina.'} <button type="button" class="vx-chip" data-nowait>Annulla</button>`}</p>`
      : waitSay ? `<p>${esc(waitSay)} <button type="button" class="vx-chip" data-nowait>Chiudi</button></p>` : '';
    const b = $('[data-nowait]');
    if (b) b.onclick = () => { wait = null; waitSay = ''; drawWait(); };
  };
  const askWait = async (out, w) => {
    out.innerHTML = '<p class="muted">Controllo cosa cambia…</p>';
    let plan;
    try { plan = await post('me/equip/plan', w.request); } catch (e) { out.innerHTML = `<div class="error">${esc(e.message)}</div>`; return; }
    if (!root.isConnected) return;
    const list = (title, l) => l.length ? `<h4>${title}</h4><ul class="syn">${l.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '';
    out.innerHTML = `${list('Non si può fare da qui', plan.problems)}${plan.steps.length ? `${list('Cosa cambia', plan.steps.map(x => x.text))}
      <p class="muted">Sei in attività${place?.activity ? ` (${esc(place.activity)})` : ''}: adesso il gioco non permette il cambio.</p>
      <p><button type="button" class="btn" data-q>${wait ? `Metti in attesa al posto di ${esc(wait.name)}` : 'Metti in attesa'}</button> <button type="button" class="btn" data-x>Annulla</button></p>` : plan.problems.length ? '' : '<p>Hai già addosso tutto.</p>'}`;
    out.querySelector('[data-x]')?.addEventListener('click', () => { out.innerHTML = ''; });
    out.querySelector('[data-q]')?.addEventListener('click', () => {
      out.innerHTML = '';
      if (wait?.busy) return;
      wait = { ...w, at: Date.now(), tries: 0 }; waitSay = ''; drawWait(); runWait();
    });
  };
  const runWait = async () => {
    const w = wait;
    if (!w || w.busy) return;
    if (Date.now() - w.at > 2 * 3600e3) { wait = null; waitSay = `${w.name}: sono passate due ore, non è più in attesa.`; return drawWait(); }
    if (place?.character === w.request.character && !place.free) return;
    w.busy = true; drawWait();
    let text, again = false;
    try {
      const plan = await post('me/equip/plan', w.request);
      if (!plan.steps.length) text = plan.problems.length ? `${w.name}: ${plan.problems.join(' ')}` : `${w.name}: hai già addosso tutto.`;
      else {
        let end = null; const bad = [];
        await send('me/equip/run', { id: plan.id }, (m) => { if (m.end) end = m; else if (!m.ok) bad.push(m.message); });
        if (!end) throw new Error('collegamento interrotto, controlla in gioco');
        if (end.error) throw new Error(end.error);
        // Il profilo può dire "in orbita" un attimo prima o dopo del gioco: in quel caso si riprova.
        again = bad.some(x => /in orbita/.test(x)) && ++w.tries < 8;
        text = end.demo ? `${w.name}: profilo di prova, ho solo simulato il cambio.` : bad.length ? `${w.name}: non tutto è riuscito. ${[...new Set(bad)][0]}.` : `${w.name} equipaggiato su ${w.who}.`;
      }
    } catch (e) { text = `${w.name}: ${e.message}`; }
    w.busy = false;
    if (!root.isConnected) return;
    if (!again && wait === w) { wait = null; waitSay = text; if (on.sound) play('look'); }
    drawWait();
  };

  // ---------- ti conviene ----------
  let tips = null, tipsAt = 0, tipsAll = false, tipsBusy = false;
  const hidden = new Set((() => { try { return JSON.parse(read(HIDE)) || []; } catch { return []; } })());
  const saveHidden = () => write(HIDE, JSON.stringify([...hidden].slice(-300)));
  const until = (t) => new Date(t).toLocaleString('it-IT', { weekday: 'long', hour: '2-digit', minute: '2-digit' });
  const tip = (t) => {
    const gun = t.itemType === 3, shop = t.from === 'vendor';
    const link = defLink('DestinyInventoryItemDefinition', t.hash) + (shop && gun && t.plugs?.length ? `?r=${t.plugs.map(x => `${x.i}:${x.hash}`).join(',')}` : '');
    const why = shop ? (t.tierType === 6 && t.verdict.is === 'first' ? 'Esotica che non hai tra i tuoi oggetti' : gun && t.verdict.is === 'first' ? 'Non hai nessuna copia' : say(t))
      : gun ? (t.have ? (t.have === '?' ? 'La tua copia non ha un voto' : `La tua copia migliore è ${t.have}`) : 'Non hai nessuna copia')
      : t.have != null ? `Ce l'hai solo ${t.have ? `di livello ${t.have}` : 'senza livello'}` : 'Pezzo del set che non hai';
    const what = shop ? (gun ? t.perks.join(' · ') : t.stat.map((n, i) => [n, STATS[i]]).sort((a, b) => b[0] - a[0]).slice(0, 3).map(([n, k]) => `${k} ${n}`).join(' · ') + ` · Totale ${t.total}`)
      : gun ? `Può uscire a caso. Cerca ${Object.entries(t.wish).map(([m, l]) => `${l.join(' + ')} (${MODE[m]})`).join(' oppure ')}` : 'Le statistiche sono casuali';
    const cost = shop && t.costs.length ? `${t.costs.map(x => `${x.quantity.toLocaleString('it-IT')} ${x.name}`).join(', ')}${t.short ? ' (non ne hai abbastanza)' : ''}` : '';
    return `<li class="cm-card tip" data-k="${esc(t.key)}"><img class="ic" src="${img(t.icon)}" alt="" loading="lazy"><div class="cm-t">
      <em>${shop ? `${esc(t.places[0])}, fino a ${until(t.until)}` : esc(t.places.slice(0, 2).join(' oppure ')) + (t.places.length > 2 ? ` e altre ${t.places.length - 2}` : '')}</em>
      <h3><a href="${link}">${esc(t.name)}</a>${gradeBadge(t.grade, esc)}</h3><p class="cm-v">${esc(why)}</p><p>${esc(what)}</p>
      <p class="cm-d">${esc([t.type, t.gearTier && `livello ${t.gearTier}`, t.model, t.set?.name, cost].filter(Boolean).join(' · '))}</p></div>
      <div class="cm-b"><button type="button" class="vx-chip" data-hide aria-label="${esc(`Non mi interessa: ${t.name}`)}">Non mi interessa</button></div></li>`;
  };
  const drawTips = () => {
    if (!tips) return;
    const list = tips.items.filter(t => !hidden.has(t.key)), show = tipsAll ? list : list.slice(0, 5), off = tips.items.length - list.length;
    $('.cm-adv').innerHTML = `${tips.error ? `<p class="cm-none">${esc(tips.error)}</p>` : ''}${show.length ? `<ul>${show.map(tip).join('')}</ul>` : '<p class="cm-none">Per ora niente che ti serva davvero.</p>'}
      <p class="cm-more">${list.length > show.length ? `<button type="button" class="vx-chip" data-all>Mostra gli altri ${list.length - show.length}</button>` : ''}${off ? `<button type="button" class="vx-chip" data-unhide>Rimetti i consigli nascosti (${off})</button>` : ''}</p>`;
  };
  $('.cm-adv').onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if ('all' in b.dataset) tipsAll = true;
    else if ('unhide' in b.dataset) { tips.items.forEach(t => hidden.delete(t.key)); saveHidden(); }
    else { hidden.add(b.closest('[data-k]').dataset.k); saveHidden(); }
    drawTips();
  };
  const loadTips = async () => {
    if (tipsBusy) return;
    tipsBusy = true; tipsAt = Date.now();
    try { const r = await api(`me/live/advice?c=${encodeURIComponent(place?.character || '')}`); if (root.isConnected) { tips = r; drawTips(); } }
    catch (e) { if (root.isConnected && !tips) $('.cm-adv').innerHTML = `<p class="cm-none">Consigli non disponibili: ${esc(e.message)}</p>`; }
    tipsBusy = false;
  };

  // ---------- appena ottenuto ----------
  const state = (w) => {
    const m = mine.get(w.instanceId);
    return m && Date.now() - m.at < 90e3 ? m : { lock: !!w.locked, mark: w.mark };
  };
  const card = (w) => {
    const v = w.verdict, s = state(w), at = fresh.get(w.instanceId), gun = w.itemType === 3;
    const top = !gun && w.stat.map((n, i) => [n, STATS[i]]).filter(x => x[0]).sort((a, b) => b[0] - a[0]).slice(0, 3);
    const perks = gun ? [...(w.perks || []).filter(x => x.cat === 'frames').map(x => x.name)] : [];
    const link = defLink('DestinyInventoryItemDefinition', w.hash) + (gun && w.plugs?.length ? `?r=${w.plugs.map(x => `${x.i}:${x.hash}`).join(',')}${w.alt?.length ? `&v=${w.alt.map(x => x.hash).join('.')}` : ''}` : '');
    const tag = at ? `Nuovo · ${clock(at)}` : away.has(w.instanceId) ? 'Mentre non c\'eri' : '';
    return `<li class="cm-card ${v.sound || 'quiet'}${at ? ' new' : ''}" data-id="${w.instanceId}"><img class="ic" src="${img(w.icon)}" alt="">
      <div class="cm-t">${tag ? `<em>${tag}</em>` : ''}<h3><a href="${link}">${esc(w.name)}</a>${gradeBadge(w.grade, esc)}</h3>
        <p class="cm-v">${esc(say(w))}</p>
        ${gun ? `<p>${esc(perks.join(' · ') || 'Nessun tratto da mostrare')}</p>${w.grade ? `<p class="cm-d">${esc(gradeWhy(w.grade))}</p>` : ''}`
          : `<p>${top.map(([n, k]) => `${k} <b>${n}</b>`).join(' · ')}${top.length ? ` · Totale <b>${w.total}</b>` : ''}</p>`}
        <p class="cm-d">${esc([w.type, w.gearTier && `livello ${w.gearTier}`, w.model, w.set?.name, w.where].filter(Boolean).join(' · '))}</p></div>
      <div class="cm-b">${s.mark === 'junk' ? '<span>Da scartare</span>' : s.lock ? '<span>Con lucchetto</span>' : ''}
        ${s.lock ? '' : `<button type="button" class="btn" data-do="keep" aria-label="${esc(`Tieni ${w.name}`)}">Tieni</button>`}${w.safe || s.mark === 'junk' ? '' : `<button type="button" class="btn" data-do="junk" aria-label="${esc(`Scarta ${w.name}`)}">Scarta</button>`}</div></li>`;
  };
  // Sempre tutti i nuovi, poi gli ultimi fino a cinque: il resto si apre a richiesta.
  let more = false;
  const drawList = () => {
    const n = Math.max(5, items.filter(w => fresh.has(w.instanceId)).length), show = more ? items : items.slice(0, n);
    $('.cm-list').innerHTML = show.map(card).join('') || '<li class="cm-none">Ancora niente da mostrare.</li>';
    const m = root.querySelector('.cm-list + .cm-more');
    m.innerHTML = items.length > show.length ? `<button type="button" class="vx-chip">Mostra gli altri ${items.length - show.length}</button>` : '';
    if (m.firstChild) m.firstChild.onclick = () => { more = true; drawList(); };
  };
  $('.cm-list').onclick = async (e) => {
    const b = e.target.closest('[data-do]');
    if (!b) return;
    const id = b.closest('[data-id]').dataset.id, w = items.find(x => x.instanceId === id);
    b.closest('.cm-b').querySelectorAll('button').forEach(x => { x.disabled = true; });
    try {
      const r = await post('me/live', { id, what: b.dataset.do });
      mine.set(id, { at: Date.now(), lock: r.lock, mark: r.mark });
      $('.cm-say').textContent = `${w.name}: ${r.lock ? 'da tenere, con il lucchetto in gioco' : 'da scartare, la trovi nella Pulizia'}.${r.demo ? ' (Profilo di prova: in gioco non cambia niente.)' : ''}`;
    } catch (err) { $('.cm-say').textContent = `${w.name}: ${err.message}`; }
    if (root.isConnected) drawList();
  };

  // ---------- suono e voce ----------
  const on = { sound: read(SOUND) === '1', voice: read(VOICE) === '1' };
  const drawSet = () => {
    const s = $('[data-sound]'), v = $('[data-voice]'), stuck = on.sound && audio?.state !== 'running';
    s.textContent = stuck ? 'Suono in pausa: tocca per riattivarlo' : on.sound ? 'Suono attivo' : 'Suono spento';
    s.classList.toggle('on', on.sound && !stuck); s.setAttribute('aria-pressed', String(on.sound));
    v.hidden = !('speechSynthesis' in window);
    v.textContent = on.voice ? 'Voce attiva' : 'Voce spenta'; v.classList.toggle('on', on.voice); v.setAttribute('aria-pressed', String(on.voice));
  };
  // Il browser permette il suono solo dopo un tocco sulla pagina.
  const wake = async () => { try { audio ||= new AudioContext(); await audio.resume(); } catch { /* senza audio */ } if (root.isConnected) drawSet(); };
  const speak = (t) => { try { const u = new SpeechSynthesisUtterance(t); u.lang = 'it-IT'; speechSynthesis.speak(u); } catch { /* senza voce */ } };
  $('[data-sound]').onclick = async () => {
    const stuck = on.sound && audio?.state !== 'running';
    if (!stuck) write(SOUND, (on.sound = !on.sound) ? '1' : '0');
    await wake();
    if (on.sound) play('good');
  };
  $('[data-voice]').onclick = () => { write(VOICE, (on.voice = !on.voice) ? '1' : '0'); drawSet(); if (on.voice) speak('Voce attiva'); else window.speechSynthesis?.cancel(); };
  root.addEventListener('click', () => { if (on.sound && audio?.state !== 'running') wake(); });

  // Più pezzi insieme: un suono solo, quello del migliore, e la voce solo per quelli che contano.
  const announce = (list) => {
    const good = list.filter(w => w.verdict.sound === 'good'), look = list.filter(w => w.verdict.sound === 'look');
    if (on.sound && (good.length || look.length)) play(good.length ? 'good' : 'look');
    if (on.voice) for (const w of (good.length ? good : look).slice(0, 3)) speak(`${w.name}. ${w.grade ? `${GRADE_LABEL[w.grade.g]}. ` : ''}${say(w)}`);
    $('.cm-say').textContent = list.length === 1 ? `Hai ottenuto ${list[0].name}.` : `Hai ottenuto ${list.length} pezzi.`;
  };

  // ---------- aggiornamento ----------
  const idle = () => place?.lastPlayed && Date.now() - new Date(place.lastPlayed) > 30 * 60e3 && !place.online && !wait;
  const drawStatus = (error) => {
    root.classList.toggle('off', !!error);
    $('[data-st]').textContent = error || `${[place?.className, place?.activity].filter(Boolean).join(' · ') || 'In attesa'}. Ultimo controllo ${clock(checked)}${idle() ? ', ogni minuto finché non giochi' : ''}`;
  };
  const refresh = async () => {
    busy = true;
    try {
      const r = await api(`me/live?v=${encodeURIComponent(version)}`);
      if (!root.isConnected) return;
      place = r.place; checked = Date.now(); fails = 0;
      if (!r.same) {
        const got = r.items.filter(w => pad(w.instanceId) > pad(seen));
        got.forEach(w => fresh.set(w.instanceId, checked));
        items = r.items; version = r.v;
        mark(); drawList();
        if (got.length) announce(got);
        if (got.some(w => w.itemType === 2)) armorArrived?.(); // forse avvicina una build al suo traguardo (upgrade-watch.js)
      }
      drawStatus(); runWait();
      // I consigli si rifanno quando arriva qualcosa di nuovo, quando cambia personaggio e ogni quarto d'ora.
      if (Date.now() - tipsAt > 15 * 60e3 || (!r.same && Date.now() - tipsAt > 30e3) || (tips?.character && place && tips.character !== place.character)) loadTips();
    } catch (e) { fails++; if (root.isConnected) drawStatus(`${e.message} Riprovo tra poco.`); }
    finally { busy = false; next = Date.now() + (fails ? Math.min(5 * 60e3, EVERY * 2 ** fails) : idle() ? IDLE : EVERY); }
  };
  const stop = ticker(() => { if (!root.isConnected) return stop(); if (!busy && Date.now() >= next) refresh(); });
  const back = () => { if (!root.isConnected) return document.removeEventListener('visibilitychange', back); if (!document.hidden && !busy && Date.now() - checked > 5e3) refresh(); };
  document.addEventListener('visibilitychange', back);

  drawLoadouts(); drawList(); drawStatus(); drawSet(); loadTips();
}
