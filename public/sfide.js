// Sfide: randomizer di classe/build/attività e percorsi a tappe ("da zero a eroe" e altri).
// Tutto resta nel browser (localStorage). Con l'accesso il sito controlla l'equipaggiamento, ma non sposta niente.
const KEY = 'bg-challenges';
const CLASS_NAMES = { 0: 'Titano', 1: 'Cacciatore', 2: 'Stregone' };
const SLOTS = [['kinetic', 'Arma cinetica'], ['energy', 'Arma energetica'], ['power', 'Arma pesante']];
const TIERS = { 2: 'comune', 3: 'non comune', 4: 'raro', 5: 'leggendario', 6: 'esotico' };

// Nomi presi dal manifest; il campo resta libero per qualsiasi altra campagna.
const CAMPAIGNS = ['I Ribelli', 'La Forma Ultima', 'L\'Eclissi', 'La Regina dei Sussurri', 'Oltre la Luce', 'I Rinnegati'];

const TWISTS = [
  'Nessun vincolo: goditela', 'Niente granate', 'Niente super', 'Niente abilità di classe', 'Solo colpi di precisione con l\'arma cinetica',
  'Non cambiare arma finché non finisci il caricatore', 'Il colpo di grazia ai boss va dato in corpo a corpo', 'Niente arma pesante contro i nemici normali',
  'Se muori, cambi arma cinetica', 'Resta sempre a terra: niente doppio salto', 'Usa la super solo per aiutare un compagno', 'Nessuna morte: se cadi, ricominci',
];

const LEVELS = {
  grigio: { label: 'Armature grigie, armi grigie o verdi', armor: 2, weapon: 3 },
  verde: { label: 'Tutto al massimo verde', armor: 3, weapon: 3 },
  blu: { label: 'Tutto al massimo blu', armor: 4, weapon: 4 },
};

const pick = (list, not) => {
  const l = list.length > 1 ? list.filter(x => x !== not) : list;
  return l[Math.floor(Math.random() * l.length)];
};
const load = () => { try { const l = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(l) ? l : []; } catch { return []; } };
const save = (list) => { try { localStorage.setItem(KEY, JSON.stringify(list.slice(0, 30))); return true; } catch { return false; } };

const ownedOf = (p) => [...p.vault, ...p.characters.flatMap(c => [...c.weapons, ...c.armor, ...c.carried])]
  .filter(it => it.instanceId && (it.itemType === 2 || it.itemType === 3));
const wornOf = (c) => [...c.weapons, ...c.armor];

// Cosa non rispetta le regole, guardando cosa ha addosso il personaggio.
export function checkRules(ch, char) {
  const worn = wornOf(char), out = [];
  if (ch.kind === 'zero' && ch.snap) {
    const old = new Set(ch.snap), start = new Set(ch.startIds);
    for (const it of worn) if (old.has(it.instanceId) && !start.has(it.instanceId)) out.push(`${it.name}: lo avevi già prima di iniziare.`);
    if (ch.subclass && char.subclass && char.subclass.name !== ch.subclass) out.push(`Hai ${char.subclass.name}, ma sei partito con ${ch.subclass}.`);
  }
  if (ch.kind === 'noexo') for (const it of worn) if (it.tierType === 6) out.push(`${it.name}: è un'esotica.`);
  if (ch.kind === 'mono') {
    const el = [...new Set(char.weapons.map(w => w.element).filter(Boolean))];
    if (el.length > 1) out.push(`Le tue armi hanno elementi diversi: ${el.join(', ')}.`);
  }
  if (ch.kind === 'random') {
    if (ch.want.cls !== char.classType) out.push(`Classe: serve ${CLASS_NAMES[ch.want.cls]}.`);
    if (char.subclass && ch.want.sub && char.subclass.name !== ch.want.sub) out.push(`Sottoclasse: serve ${ch.want.sub}.`);
    for (const [slot, label] of SLOTS) {
      const w = ch.want[slot], has = char.weapons.find(x => x.slot === slot);
      if (w && (w.id ? has?.instanceId !== w.id : has?.type !== w.name)) out.push(`${label}: serve ${w.name}.`);
    }
    if (ch.want.exo && !char.armor.some(a => a.name === ch.want.exo)) out.push(`Armatura esotica: serve ${ch.want.exo}.`);
  }
  return out;
}

// Le tappe sulle rarità si segnano da sole quando compare un pezzo nuovo di quella rarità.
export function autoSteps(ch, items) {
  if (!ch.snap) return 0;
  const old = new Set(ch.snap);
  const best = Math.max(0, ...items.filter(it => !old.has(it.instanceId)).map(it => it.tierType || 0));
  let n = 0;
  for (const s of ch.steps) if (s.tier && !s.done && best >= s.tier) { s.done = true; n++; }
  return n;
}

export function createChallenges({ $app, api, esc, icon, defLink, ITEM_TBL, profile, loggedIn }) {
  const progress = (ch) => { const d = ch.steps.filter(s => s.done).length; return `${d} su ${ch.steps.length}`; };
  const add = (ch) => {
    const list = load();
    const item = { id: `${Date.now()}`, at: Date.now(), ...ch };
    if (!save([item, ...list])) { alert('Il browser non ha spazio per salvare la sfida: elimina qualche sfida vecchia.'); return; }
    location.hash = `#/sfide/${item.id}`;
  };
  const steps = (l) => l.map(t => typeof t === 'string' ? { t, done: false } : { ...t, done: false });

  async function viewList() {
    const [pool, prof] = await Promise.all([api('challenges'), profile()]);
    const list = load(), open = list.filter(c => !c.doneAt), done = list.filter(c => c.doneAt);
    const row = (c) => `<li><a href="#/sfide/${c.id}"><b>${esc(c.name)}</b></a> <span class="muted">${c.doneAt ? `completata il ${new Date(c.doneAt).toLocaleDateString('it-IT')}` : `tappe: ${progress(c)}`}</span></li>`;

    $app.innerHTML = `<h1 class="page-title">Sfide</h1>
      <p class="muted">Per quando non sai cosa fare: lascia decidere al caso, oppure scegli un percorso a tappe. I progressi restano in questo browser.</p>
      ${open.length ? `<section class="panel"><h3>In corso</h3><ul class="syn">${open.map(row).join('')}</ul></section>` : ''}
      <section class="panel"><h3>Lascia decidere al caso</h3>
        ${prof ? '<p><label class="check"><input type="checkbox" id="rMine" checked> Pesca solo tra le armi e le esotiche che possiedo</label></p>' : `<p class="muted">Pesco tra tutto quello che c'è nel gioco. ${loggedIn() ? '' : 'Se <a href="#/me">accedi con Bungie</a> posso pescare solo tra la tua roba.'}</p>`}
        <p><label>Classe <select id="rCls"><option value="">A caso</option>${Object.entries(CLASS_NAMES).map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}</select></label></p>
        <div id="rOut"></div>
        <p><button class="btn" type="button" id="rAll">Rimescola tutto</button> <button class="btn" type="button" id="rGo">Accetta la sfida</button> <a class="btn" id="rBuild" href="#/b">Apri nel builder</a></p>
        <p class="muted">Blocca le righe che ti piacciono: rimescolando restano. Alcune attività sono disponibili solo a rotazione: se oggi non c'è, ripescala.</p></section>
      <section class="panel"><h3>Da zero a eroe</h3>
        <p>Scegli una campagna e parti con l'equipaggiamento più povero. Da lì usi solo quello che trovi giocando, fino alle esotiche.</p>
        <form id="zForm" class="filters-inline">
          <label>Campagna <input name="camp" list="zCamps" value="I Ribelli" required maxlength="60"></label><datalist id="zCamps">${CAMPAIGNS.map(c => `<option value="${esc(c)}">`).join('')}</datalist>
          <label>Partenza <select name="level">${Object.entries(LEVELS).map(([k, l]) => `<option value="${k}">${l.label}</option>`).join('')}</select></label>
          ${prof ? `<label>Personaggio <select name="char">${prof.characters.map(c => `<option value="${c.id}">${esc(c.className)} ◆ ${c.light}</option>`).join('')}</select></label>` : ''}
          <button class="btn">Inizia</button></form>
        <div id="zOut" aria-live="polite"></div>
        <p class="muted">${prof ? 'Prima di premere Inizia equipaggia in gioco la partenza e la sottoclasse: il sito ricorda cosa possiedi adesso, così poi riconosce i pezzi nuovi.' : 'Senza accesso le tappe le segni tu a mano.'}</p></section>
      <section class="panel"><h3>Altri percorsi</h3><div class="sf-list">${presets(pool).map((p, i) => `<div><h4>${esc(p.name)}</h4><p class="muted">${esc(p.desc)}</p><button class="btn-sm" type="button" data-preset="${i}">Inizia (${p.steps.length} tappe)</button></div>`).join('')}</div></section>
      <section class="panel"><h3>Crea la tua</h3><form id="cForm" class="sf-form">
        <label>Nome <input name="name" required maxlength="80"></label>
        <label>Regole, una per riga <textarea name="rules" rows="3" maxlength="1500"></textarea></label>
        <label>Tappe, una per riga <textarea name="steps" rows="4" required maxlength="3000"></textarea></label>
        <button class="btn">Crea la sfida</button></form></section>
      ${done.length ? `<section class="panel"><h3>Completate</h3><ul class="syn">${done.map(row).join('')}</ul></section>` : ''}`;

    // ----- randomizer -----
    const r = {}, locked = new Set(), builders = {};
    const el = (id) => document.getElementById(id);
    const mine = () => !!el('rMine')?.checked;
    const all = prof ? ownedOf(prof) : [];
    // Con "solo la mia roba" si pesca tra le classi che si hanno davvero.
    const classes = () => mine() && prof.characters.length ? [...new Set(prof.characters.map(c => c.classType))] : [0, 1, 2];
    const weaponPool = (slot) => mine() ? all.filter(it => it.slot === slot && it.itemType === 3) : pool.weapons[slot].map(name => ({ name }));
    const ROWS = [['cls', 'Classe'], ['sub', 'Sottoclasse'], ...SLOTS, ['exo', 'Armatura esotica'], ['act', 'Attività'], ['twist', 'Vincolo']];
    async function roll(key) {
      if (key === 'cls') {
        const fixed = el('rCls').value;
        r.cls = fixed !== '' ? Number(fixed) : pick(classes(), r.cls);
        return;
      }
      const b = builders[r.cls] ??= await api(`builder?cls=${r.cls}`);
      if (key === 'sub') r.sub = pick(b.subclasses, r.sub);
      else if (key === 'exo') {
        const names = new Set(all.map(it => it.name));
        r.exo = pick(mine() ? b.exoticArmor.filter(e => names.has(e.name)) : b.exoticArmor, r.exo) || null;
      } else if (key === 'act') { const kind = pick(Object.keys(pool.activities).filter(k => pool.activities[k].length)); r.act = { ...pick(pool.activities[kind]), kind }; }
      else if (key === 'twist') r.twist = pick(TWISTS, r.twist);
      else {
        // Una sola arma esotica alla volta.
        const other = SLOTS.some(([s]) => s !== key && r[s]?.tierType === 6);
        r[key] = pick(weaponPool(key).filter(w => !other || w.tierType !== 6), r[key]) || null;
      }
    }
    async function rollAll() {
      const before = r.cls;
      if (!locked.has('cls') || r.cls == null) await roll('cls');
      if (r.cls !== before) { locked.delete('sub'); locked.delete('exo'); }
      // Le righe non bloccate si svuotano prima, così un'esotica vecchia non limita quelle nuove.
      for (const [s] of SLOTS) if (!locked.has(s)) r[s] = null;
      const order = [...SLOTS].sort(() => Math.random() - .5).map(([s]) => s);
      for (const k of ['sub', ...order, 'exo', 'act', 'twist']) if (!locked.has(k)) await roll(k);
      draw();
    }
    const label = (k) => {
      const v = r[k];
      if (k === 'cls') return `<b>${CLASS_NAMES[v]}</b>`;
      if (k === 'twist') return `<b>${esc(v)}</b>`;
      if (!v) return '<span class="muted">Niente da pescare: libera scelta</span>';
      const tbl = k === 'act' ? 'DestinyActivityDefinition' : ITEM_TBL, id = v.id || v.hash;
      const name = id ? `<a href="${defLink(tbl, id)}"><b>${esc(v.name)}</b></a>` : `<b>${esc(v.name)}</b>`;
      return `${k !== 'act' && v.icon ? icon(v, 'sm') : ''} ${name} ${k === 'act' ? `<small class="muted">${esc(v.kind)}</small>` : v.type ? `<small class="muted">${esc(v.type)}</small>` : ''}`;
    };
    function draw() {
      if (!el('rOut')) return; // nel frattempo si è cambiata pagina
      el('rOut').innerHTML = `<table class="sf-rand">${ROWS.map(([k, n]) => `<tr><th scope="row">${n}</th><td>${label(k)}</td>
        <td><button class="btn-sm" type="button" data-roll="${k}">Ripesca</button> <button class="btn-sm ${locked.has(k) ? 'on' : ''}" type="button" data-lock="${k}" aria-pressed="${locked.has(k)}">${locked.has(k) ? 'Bloccata' : 'Blocca'}</button></td></tr>`).join('')}</table>`;
      el('rOut').querySelectorAll('[data-lock]').forEach(b => { b.onclick = () => { const k = b.dataset.lock; if (!locked.delete(k)) locked.add(k); draw(); }; });
      el('rOut').querySelectorAll('[data-roll]').forEach(b => { b.onclick = async () => {
        const k = b.dataset.roll, before = r.cls;
        await roll(k);
        if (k === 'cls' && r.cls !== before) { locked.delete('sub'); locked.delete('exo'); await roll('sub'); await roll('exo'); }
        draw();
      }; });
      const q = new URLSearchParams({ c: r.cls });
      if (r.sub) q.set('s', r.sub.id);
      if (r.exo) q.set('x', r.exo.id);
      const ids = SLOTS.map(([s]) => r[s]?.instanceId).filter(Boolean);
      if (ids.length) q.set('a', ids.join('.'));
      el('rBuild').href = `#/b?${q}`;
    }
    el('rAll').onclick = rollAll;
    el('rCls').onchange = () => { locked.delete('cls'); rollAll(); };
    if (el('rMine')) el('rMine').onchange = () => { locked.clear(); rollAll(); };
    el('rGo').onclick = () => {
      const w = (s) => r[s] && { name: r[s].name, id: r[s].instanceId || null };
      add({ kind: 'random', name: `${r.act?.name || 'Sfida'} con ${r.sub?.name || CLASS_NAMES[r.cls]}`, build: el('rBuild').getAttribute('href'),
        want: { cls: r.cls, sub: r.sub?.name, exo: r.exo?.name, kinetic: w('kinetic'), energy: w('energy'), power: w('power') },
        rules: [`Classe: ${CLASS_NAMES[r.cls]}`, r.sub && `Sottoclasse: ${r.sub.name}`, ...SLOTS.map(([s, n]) => r[s] && `${n}: ${r[s].name}`), r.exo && `Armatura esotica: ${r.exo.name}`, `Vincolo: ${r.twist}`].filter(Boolean),
        steps: steps(['Equipaggia la build', `Attività: ${r.act?.name || 'a scelta'}`]) });
    };
    await rollAll();

    // ----- da zero a eroe -----
    let anyway = false;
    if (!el('zForm')) return;
    el('zForm').onchange = () => { anyway = false; };
    el('zForm').onsubmit = async (e) => {
      e.preventDefault();
      const f = e.target, level = LEVELS[f.level.value], camp = f.camp.value.trim(), charId = f.char?.value;
      let extra = {};
      if (charId) {
        el('zOut').innerHTML = '<p class="muted">Controllo cosa hai addosso…</p>';
        let fresh;
        try { fresh = await profile(true); } catch { /* sotto */ }
        const c = fresh?.characters.find(x => x.id === charId);
        if (!c) { el('zOut').innerHTML = '<div class="error">Non riesco a leggere il profilo: riprova tra poco.</div>'; return; }
        const bad = wornOf(c).filter(it => (it.tierType || 0) > (it.itemType === 3 ? level.weapon : level.armor));
        if (bad.length && !anyway) {
          anyway = true;
          el('zOut').innerHTML = `<p>Per partire da zero questi pezzi sono troppo rari:</p><ul class="syn">${bad.map(it => `<li>${esc(it.name)} <span class="muted">${esc(TIERS[it.tierType] || '')}</span></li>`).join('')}</ul>
            <p class="muted">Cambiali in gioco e premi di nuovo Inizia. Se non hai niente di più povero premi Inizia lo stesso: varranno come partenza.</p>`;
          return;
        }
        extra = { char: charId, subclass: c.subclass?.name || null, startIds: wornOf(c).map(it => it.instanceId), snap: ownedOf(fresh).map(it => it.instanceId) };
      }
      add({ kind: 'zero', name: `Da zero a eroe: ${camp}`, ...extra,
        rules: [`Partenza: ${level.label.toLowerCase()}`, 'Equipaggi solo quello che ottieni dopo l\'inizio', 'Niente dal deposito, dalle Collezioni o dagli altri personaggi',
          extra.subclass ? `Una sola sottoclasse: ${extra.subclass}` : 'Una sola sottoclasse, scelta all\'inizio'],
        steps: steps(['Prima missione completata', { t: 'Primo pezzo non comune (verde) o migliore', tier: 3 }, { t: 'Primo pezzo raro (blu) o migliore', tier: 4 },
          'Metà campagna', { t: 'Primo pezzo leggendario (viola) o migliore', tier: 5 }, { t: 'Prima esotica trovata', tier: 6 }, `Campagna completata: ${camp}`]) });
    };

    // ----- altri percorsi e sfide proprie -----
    $app.querySelectorAll('[data-preset]').forEach(b => { b.onclick = () => { const { desc, steps: s, ...p } = presets(pool)[Number(b.dataset.preset)]; add({ ...p, steps: steps(s) }); }; });
    el('cForm').onsubmit = (e) => {
      e.preventDefault();
      const lines = (v) => v.split('\n').map(x => x.trim()).filter(Boolean).slice(0, 60);
      const s = lines(e.target.steps.value);
      if (s.length) add({ kind: 'custom', name: e.target.name.value.trim() || 'La mia sfida', rules: lines(e.target.rules.value), steps: steps(s) });
    };
  }

  const presets = (pool) => [
    { kind: 'arsenal', name: 'Tutto l\'arsenale', desc: 'Completa un\'attività con ogni tipo di arma come arma principale.', rules: ['Almeno metà dei colpi di grazia con l\'arma della tappa'], steps: [...new Set(Object.values(pool.weapons).flat())].sort((a, b) => a.localeCompare(b, 'it')) },
    { kind: 'dungeons', name: 'Il giro delle segrete', desc: 'Tutte le segrete, una dopo l\'altra.', rules: ['Ogni segreta va finita dall\'inizio'], steps: pool.activities.Segreta.map(a => a.name) },
    { kind: 'raids', name: 'Il giro delle incursioni', desc: 'Tutte le incursioni, con la tua squadra.', rules: ['Ogni incursione va finita dall\'inizio'], steps: pool.activities.Incursione.map(a => a.name) },
    { kind: 'noexo', name: 'Senza esotiche', desc: 'Niente armi o armature esotiche, dalle operazioni a una segreta.', rules: ['Nessun pezzo esotico equipaggiato'], steps: ['Tre operazioni dell\'Avanguardia', 'Una partita di Azzardo', 'Tre partite nel Crogiolo', 'Una missione esotica', 'Una segreta completa'] },
    { kind: 'mono', name: 'Un solo elemento', desc: 'Tutte e tre le armi dello stesso elemento, e la sottoclasse abbinata.', rules: ['Tre armi dello stesso elemento', 'Sottoclasse dello stesso elemento (con armi cinetiche, quella che vuoi)'], steps: ['Un\'operazione con armi ad Arco', 'Una con armi Solari', 'Una con armi a Vuoto', 'Una con armi a Stasi', 'Una con armi a Telascura'] },
  ];

  async function viewOne(id) {
    const list = load(), ch = list.find(c => c.id === id);
    if (!ch) { $app.innerHTML = '<div class="empty">Questa sfida non c\'è più. <a href="#/sfide">Torna alle sfide</a></div>'; return; }
    const store = () => save(load().map(c => c.id === id ? ch : c));
    const checkable = ['zero', 'random', 'noexo', 'mono'].includes(ch.kind) && !(ch.kind === 'zero' && !ch.snap);
    const prof = checkable && !ch.doneAt ? await profile() : null;
    const chars = prof ? prof.characters.filter(c => !ch.char || c.id === ch.char) : [];
    $app.innerHTML = `<p><a href="#/sfide">← Sfide</a></p><h1 class="page-title">${esc(ch.name)}</h1>
      <p class="muted">Iniziata il ${new Date(ch.at).toLocaleDateString('it-IT')} · tappe: <span id="sfN">${progress(ch)}</span>${ch.doneAt ? ` · <b>completata il ${new Date(ch.doneAt).toLocaleDateString('it-IT')}</b>` : ''}</p>
      ${ch.rules.length ? `<section class="panel"><h3>Regole</h3><ul class="syn">${ch.rules.map(t => `<li>${esc(t)}</li>`).join('')}</ul>${ch.build ? `<p><a class="btn" href="${esc(ch.build)}">Apri nel builder</a></p>` : ''}</section>` : ''}
      <section class="panel"><h3>Tappe</h3><div class="sf-steps">${ch.steps.map((s, i) => `<label><input type="checkbox" data-step="${i}" ${s.done ? 'checked' : ''}> ${esc(s.t)}</label>`).join('')}</div>
        <p id="sfEnd"></p></section>
      ${chars.length ? `<section class="panel"><h3>Controllo</h3><p>${chars.length > 1 ? `<select id="sfChar" aria-label="Personaggio">${chars.map(c => `<option value="${c.id}">${esc(c.className)} ◆ ${c.light}</option>`).join('')}</select> ` : ''}<button class="btn" type="button" id="sfCheck">Controlla cosa ho addosso</button></p><div id="sfOut" aria-live="polite"></div></section>` : ''}
      <section class="panel"><h3>Note</h3><textarea id="sfNote" rows="3" maxlength="4000" aria-label="Note" placeholder="Com'è andata, cosa hai trovato…">${esc(ch.note || '')}</textarea></section>
      <p><button class="btn-sm" type="button" id="sfDel">Elimina questa sfida</button></p>`;
    const el = (i) => document.getElementById(i);
    const drawEnd = () => {
      el('sfN').textContent = progress(ch);
      const ready = ch.steps.every(s => s.done);
      el('sfEnd').innerHTML = ch.doneAt || !ready ? '' : '<button class="btn" type="button" id="sfDone">Sfida completata!</button>';
      if (el('sfDone')) el('sfDone').onclick = () => { ch.doneAt = Date.now(); delete ch.snap; delete ch.startIds; store(); viewOne(id); };
    };
    $app.querySelectorAll('[data-step]').forEach(b => { b.disabled = !!ch.doneAt; b.onchange = () => { ch.steps[Number(b.dataset.step)].done = b.checked; store(); drawEnd(); }; });
    drawEnd();
    el('sfNote').onchange = () => { ch.note = el('sfNote').value; store(); };
    // Due clic per eliminare: il primo chiede conferma nel pulsante.
    el('sfDel').onclick = (e) => {
      if (!e.target.dataset.sure) { e.target.dataset.sure = '1'; e.target.textContent = 'Sicuro? Premi ancora per eliminare'; return; }
      save(load().filter(c => c.id !== id)); location.hash = '#/sfide';
    };
    if (el('sfCheck')) el('sfCheck').onclick = async () => {
      const out = el('sfOut');
      out.innerHTML = '<p class="muted">Leggo il tuo profilo…</p>';
      const fresh = await profile(true).catch(() => null);
      const char = fresh?.characters.find(c => c.id === (el('sfChar')?.value || chars[0].id));
      if (!char) { out.innerHTML = '<div class="error">Non riesco a leggere il profilo: riprova tra poco.</div>'; return; }
      const bad = checkRules(ch, char), n = autoSteps(ch, ownedOf(fresh));
      if (n) { store(); $app.querySelectorAll('[data-step]').forEach(b => { b.checked = ch.steps[Number(b.dataset.step)].done; }); drawEnd(); }
      out.innerHTML = `${bad.length ? `<p><b>Non rispetta le regole:</b></p><ul class="syn">${bad.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : '<p><b>Tutto in regola.</b></p>'}
        ${n ? `<p>${n === 1 ? 'Ho segnato una tappa nuova' : `Ho segnato ${n} tappe nuove`} grazie ai pezzi che hai trovato.</p>` : ''}
        <p class="muted">Bungie può impiegare qualche minuto ad aggiornare il profilo mentre giochi.</p>`;
    };
  }

  // Riquadro in home: la sfida in corso, oppure l'invito a pescarne una.
  function homeBox() {
    const box = document.getElementById('homeSfide');
    if (!box) return;
    const ch = load().find(c => !c.doneAt), next = ch?.steps.find(s => !s.done);
    box.innerHTML = `<h2>Sfide</h2>${ch ? `<p>In corso: <a href="#/sfide/${ch.id}"><b>${esc(ch.name)}</b></a>, tappe ${progress(ch)}.${next ? ` Prossima: ${esc(next.t)}.` : ''}</p>`
      : '<p class="muted">Non sai cosa fare? Fatti dare classe, build e attività a caso, oppure rifai una campagna partendo da zero.</p>'}
      <p><a class="btn" href="#/sfide">${ch ? 'Tutte le sfide' : 'Scegli una sfida'}</a></p>`;
  }
  return { view: (id) => id ? viewOne(id) : viewList(), homeBox };
}
