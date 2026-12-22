// Claude come Spettro — two studies side by side:
//   spettro-vivo  : the BlueGhost mark as a living Ghost (opens when Claude reads), live feed, personal questions, setup in one panel
//   spettro-guida : the same pieces as a premium three-step guide
import { onlineBody, wireOnline } from './claude-online.js';

const VIEWS = new Set(['spettro-vivo', 'spettro-guida']);
export const isSpettroIdea = (v) => VIEWS.has(v);

const TOOL_TITLE = {
  cerca: 'Cerca nel database', scheda: 'Scheda completa', sinergie: 'Sinergie', oggi: 'Cosa fare oggi', personaggi: 'I miei personaggi',
  inventario: 'I miei oggetti', imprese: 'Taglie e missioni', titoli: 'Titoli', mappe: 'Mappe', crea_build: 'Crea una build',
};
const LIVE_FOR = 10 * 60e3; // "listening" while Claude asked something in the last 10 minutes

// The BlueGhost mark, split into four quarters that can open.
export const ghostSvg = () => {
  const turn = (i, body) => `<g transform="rotate(${i * 90} 64 64)">${body}</g>`;
  const shell = [0, 1, 2, 3].map(i => turn(i, `<path class="arc" d="M116.71 69.54A53 53 0 0 1 69.54 116.71"/>
      <path d="M101.49 74.75A39 39 0 0 1 74.75 101.49Q75.69 102.25 77.12 102.1A40.3 40.3 0 0 0 102.1 77.12Z"/>`)).join('');
  const blades = [0, 1, 2, 3].map(i => turn(i, '<path d="M63 16 48 47 55 54 63 44ZM65 16 80 47 73 54 65 44Z"/><rect x="62.3" y="4.5" width="3.4" height="3.4"/>')).join('');
  return `<div class="sp-ghost" aria-hidden="true"><div class="ring r2"></div><div class="ring r1"></div><div class="halo"></div>
    <svg viewBox="0 0 128 128"><defs><linearGradient id="sp-grad" gradientUnits="userSpaceOnUse" x1="12" y1="112" x2="102" y2="15">
      <stop stop-color="#0645E8"/><stop offset=".48" stop-color="#199BF5"/><stop offset="1" stop-color="#46F0F5"/></linearGradient></defs>
      <g class="q shell">${shell}</g><g class="q blades">${blades}</g>
      <path class="core" d="M64 52C66 60 68 62 76 64 68 66 66 68 64 76 62 68 60 66 52 64 60 62 62 60 64 52Z"/></svg></div>`;
};

export const ago = (t) => {
  const s = Math.max(0, Math.round((Date.now() - t) / 1000));
  if (s < 60) return 'adesso';
  if (s < 3600) return `${Math.round(s / 60)} min fa`;
  if (s < 86400) return `${Math.round(s / 3600)} h fa`;
  return new Date(t).toLocaleDateString('it-IT');
};

// Questions built from the player's own data; generic ones fill any gap.
export function personalPrompts(profile, img) {
  const chars = profile?.characters || [];
  const c = chars[0], out = [];
  const tracked = profile?.triumphs?.tracked;
  if (tracked) {
    const o = tracked.objectives?.[0];
    out.push({ q: `Come completo ${tracked.name}?${o ? ` Sono a ${o.progress}/${o.total}.` : ''}`, icon: tracked.icon, tools: ['cerca', 'scheda'] });
  }
  const bounties = chars.flatMap(x => x.bounties || []);
  out.push({ q: bounties.length ? `Cosa mi conviene fare oggi? Ho ${bounties.length} taglie aperte.` : 'Cosa mi conviene fare oggi?', icon: bounties[0]?.icon, tools: ['oggi', 'imprese'] });
  if (c?.subclass) out.push({ q: c.subclass.name.includes(c.className) ? `Fammi una build ${c.subclass.name} con quello che ho nel deposito.` : `Fammi una build ${c.subclass.name} per i ${c.className} con quello che ho nel deposito.`, icon: c.subclass.icon, tools: ['personaggi', 'inventario', 'crea_build'] });
  const w = c?.weapons?.[0];
  if (w) out.push({ q: `Ho nel deposito un ${String(w.type || 'arma').toLowerCase()} migliore di ${w.name}?`, icon: w.icon, tools: ['inventario', 'scheda'] });
  const generic = [
    { q: 'Quanto mi manca per il prossimo titolo?', tools: ['titoli'] },
    { q: 'Quali armi con un buon roll per le incursioni ho già?', tools: ['inventario'] },
    { q: 'Cosa genera Volatile e chi ne approfitta?', tools: ['sinergie'] },
    { q: 'Cosa fare oggi?', tools: ['oggi'] },
  ];
  while (out.length < 4) out.push(generic[out.length]);
  return out.slice(0, 4).map(p => ({ ...p, icon: p.icon ? img(p.icon) : '/favicon.svg' }));
}

export async function viewSpettroIdea(view, { $app, api, esc, img, stale }) {
  const vivo = view === 'spettro-vivo';
  const [s, me, profile] = await Promise.all([
    api('mcp').catch(() => ({})),
    api('me').catch(() => ({})),
    api('me/profile').catch(() => null),
  ]);
  if (stale()) return;
  const prompts = personalPrompts(profile, img);
  const live = (st) => !!(st.lastUse && Date.now() - st.lastUse < LIVE_FOR);

  // ---- pieces ----
  const statusPill = (st) => `<span class="sp-status"><i></i>${live(st)
    ? `<b>Claude è in ascolto</b> · ultima richiesta ${ago(st.lastUse)}`
    : st.lastUse ? `<b>In attesa</b> · ultima richiesta ${ago(st.lastUse)}` : '<b>In attesa di Claude</b> · nessuna richiesta da quando il sito è acceso'}</span>`;
  const promptCards = () => `<div class="sp-prompts">${prompts.map((p, i) => `<button type="button" class="sp-prompt sp-glass" data-p="${i}">
      <img src="${esc(p.icon)}" alt=""><span><q>${esc(p.q)}</q>
      <span class="sp-tools">${p.tools.map(t => `<span class="sp-tool">${esc(TOOL_TITLE[t] || t)}</span>`).join('')}</span></span>
      <span class="sp-copy">Copia</span></button>`).join('')}</div>`;
  const feedItems = (st) => (st.recent || []).length
    ? `<ol>${st.recent.slice(0, 5).map(r => `<li data-at="${r.at}"><i></i><span><b>${esc(r.title)}</b>${r.hint ? ` · ${esc(r.hint)}` : ''}</span><time>${ago(r.at)}</time></li>`).join('')}</ol>`
    : '<p class="sp-empty">Ancora niente. Quando Claude legge qualcosa da BlueGhost, compare qui.</p>';
  const feed = (st) => `<aside class="sp-feed sp-glass" aria-live="polite"><p class="sp-label">Ultime letture di Claude</p><div class="sp-feed-list">${feedItems(st)}</div></aside>`;

  const acct = (st) => {
    if (st.linked) return `<div class="sp-acct"><span class="sp-ok">Collegato</span><span>${st.active ? 'Claude può leggere il tuo profilo.' : 'Serve di nuovo l\'accesso: <a href="#/me">accedi con Bungie</a>.'}</span>
      <button class="sp-btn is-ghost" data-act="unlink">Scollega</button></div>`;
    if (st.user && !st.mine) return `<div class="sp-acct"><span>Vuoi che Claude legga il profilo di <b>${esc(st.user)}</b>?</span><button class="sp-btn" data-act="link">Collega il mio account</button></div>`;
    if (me?.demo) return `<div class="sp-acct"><span>Stai guardando il <b>profilo di prova</b>. Per far leggere a Claude i tuoi personaggi, accedi con il tuo account.</span>
      <a class="sp-btn" href="#/me">Accedi con Bungie</a></div>`;
    return '<div class="sp-acct"><a class="sp-btn" href="#/me">Accedi con Bungie</a><span>Senza account Claude può comunque usare il database.</span></div>';
  };
  const code = `claude mcp add --scope user blueghost -- node "${s.script || ''}"`;
  const json = JSON.stringify({ mcpServers: { blueghost: { command: 'node', args: [s.script || ''] } } }, null, 2);
  // Long local paths: show the end, copy the whole thing.
  const short = (p) => { const parts = String(p || '').split(/[\\/]/); return parts.length > 3 ? `<span class="p">…\\</span>${esc(parts.slice(-3).join('\\'))}` : esc(p); };
  const connectBody = () => `<div class="sp-tabs" role="tablist">
      <button class="sp-tab" role="tab" aria-selected="true" data-tab="code">Claude Code</button>
      <button class="sp-tab" role="tab" aria-selected="false" data-tab="app">App Claude</button></div>
    <div data-pane="code"><p class="sp-how">Esegui in un terminale, poi apri una nuova sessione.</p>
      <div class="sp-code"><pre>claude mcp add --scope user blueghost -- node "${short(s.script)}"</pre><button class="sp-btn" data-copy="code">Copia</button></div></div>
    <div data-pane="app" hidden><p class="sp-how">Impostazioni → Sviluppatore → Modifica configurazione. Se il file ha già <code>mcpServers</code>, aggiungi solo <code>blueghost</code>, poi riavvia l'app.</p>
      <div class="sp-code is-json"><pre>${esc(json).replace(esc(JSON.stringify(s.script || '').slice(1, -1)), `${short(s.script)}`)}</pre><button class="sp-btn" data-copy="json">Copia</button></div></div>`;
  const privacy = '<p class="sp-note">Quello che Claude legge entra nella conversazione, quindi arriva ad Anthropic. Può solo leggere: per equipaggiare ti dà un link al builder e confermi tu. I token di Bungie restano nel sito. BlueGhost deve restare acceso mentre parli con Claude.</p>';

  if (!s.local) {
    $app.innerHTML = `<article class="sp-page sp-${vivo ? 'vivo' : 'guida'}"><div class="sp-wrap"><p class="sp-eyebrow">Compagno</p><h1 class="sp-title">Claude come Spettro</h1>
      <p class="sp-lede">${s.url ? 'Collega Claude: legge il database, i tuoi personaggi e il deposito da BlueGhost e ci ragiona con te.' : 'Per ora funziona solo dal computer dove gira BlueGhost.'}</p>${s.url ? onlineBody(s, esc) : ''}</div></article>`;
    if (s.url) wireOnline($app, () => viewSpettroIdea(view, { $app, api, esc, img, stale }));
    return;
  }

  const render = (error = '') => {
    const lit = live(s) ? ' is-live' : '';
    $app.innerHTML = vivo ? `<article class="sp-page sp-vivo${lit}"><div class="sp-wrap">
        ${error ? `<div class="sp-error">${esc(error)}</div>` : ''}
        <section class="sp-hero">
          <div>
            <p class="sp-eyebrow">Compagno · Claude</p>
            <h1 class="sp-title">Claude come<br>Spettro</h1>
            <p class="sp-lede">Chiedi a Claude come faresti col tuo Spettro. Legge il database, i tuoi personaggi e il deposito da BlueGhost e ci ragiona con te.</p>
            ${statusPill(s)}
            <div class="sp-ask"><p class="sp-label">Chiedi al tuo Spettro <small>clic per copiare</small></p>${promptCards()}</div>
          </div>
          <div class="sp-stage">${ghostSvg()}${feed(s)}</div>
        </section>
        <section class="sp-connect sp-glass">
          <div><p class="sp-eyebrow">Una volta sola</p><h3 style="margin-top:12px">Collega Claude</h3>
            <p class="sp-lead">Aggiungi BlueGhost a Claude Code o all'app. Basta uno dei due.</p>${acct(s)}</div>
          <div>${connectBody()}${privacy}</div>
        </section>
      </div></article>`
      : `<article class="sp-page sp-guida${lit}"><div class="sp-wrap">
        ${error ? `<div class="sp-error">${esc(error)}</div>` : ''}
        <header class="sp-head"><div><p class="sp-eyebrow">Compagno · Claude</p><h1 class="sp-title">Claude come Spettro</h1>
          <p class="sp-lede">Tre passi e Claude legge il database, i tuoi personaggi e il deposito da BlueGhost, e ci ragiona con te.</p>${statusPill(s)}</div>${ghostSvg()}</header>
        <div class="sp-steps">
          <section class="sp-step sp-glass${s.linked && s.active ? ' is-done' : ''}"><div class="sp-step-num"><span>1</span><h3>Il tuo account</h3><em>${s.linked && s.active ? 'Fatto' : 'Facoltativo'}</em></div>${acct(s)}
            <p class="sp-note">Senza account Claude usa solo il database. Con l'account legge anche personaggi e deposito.</p></section>
          <section class="sp-step sp-glass${s.lastUse ? ' is-done' : ''}"><div class="sp-step-num"><span>2</span><h3>Aggiungi BlueGhost a Claude</h3><em>${s.lastUse ? 'Collegato' : 'Una volta sola'}</em></div>${connectBody()}</section>
          <section class="sp-step sp-glass is-wide"><div class="sp-step-num"><span>3</span><h3>Chiedi</h3><em>Domande dai tuoi dati · clic per copiare</em></div>${promptCards()}${privacy}</section>
        </div>
      </div></article>`;
    wire();
  };

  const wire = () => {
    $app.querySelectorAll('.sp-tab').forEach(t => t.onclick = () => {
      $app.querySelectorAll('.sp-tab').forEach(x => x.setAttribute('aria-selected', String(x === t)));
      $app.querySelectorAll('[data-pane]').forEach(p => { p.hidden = p.dataset.pane !== t.dataset.tab; });
    });
    $app.querySelectorAll('[data-copy]').forEach(b => b.onclick = async () => {
      const ok = await navigator.clipboard?.writeText(b.dataset.copy === 'code' ? code : json).then(() => true, () => false);
      b.textContent = ok ? 'Copiato' : 'Copia a mano';
      setTimeout(() => { b.textContent = 'Copia'; }, 2200);
    });
    $app.querySelectorAll('.sp-prompt').forEach(b => b.onclick = async () => {
      const ok = await navigator.clipboard?.writeText(prompts[b.dataset.p].q).then(() => true, () => false);
      const tag = b.querySelector('.sp-copy');
      b.classList.add('is-done');
      tag.textContent = ok ? 'Copiata · incollala in Claude' : 'Selezionala e copiala';
      setTimeout(() => { b.classList.remove('is-done'); tag.textContent = 'Copia'; }, 2600);
    });
    $app.querySelectorAll('[data-act]').forEach(b => b.onclick = async () => {
      const res = await fetch(`/api/mcp/${b.dataset.act}`, { method: 'POST' }).catch(() => null);
      Object.assign(s, await api('mcp').catch(() => ({})));
      render(res?.ok ? '' : (await res?.json().catch(() => null))?.error || 'Il sito non risponde.');
    });
  };

  render();

  // Stay alive: poll the status, light the Ghost and slide new reads into the feed.
  let page = $app.querySelector('.sp-page');
  const tick = async () => {
    if (stale() || !page.isConnected) return;
    const next = await api('mcp').catch(() => null);
    if (stale() || !page.isConnected) return;
    if (next) {
      const newest = next.recent?.[0]?.at || 0, had = s.recent?.[0]?.at || 0, first = !s.lastUse && next.lastUse;
      Object.assign(s, next);
      // First contact from Claude: redraw so the steps and status catch up, then keep polling.
      if (first) { render(); page = $app.querySelector('.sp-page'); setTimeout(tick, 4000); return; }
      page.classList.toggle('is-live', live(s));
      page.querySelector('.sp-status').outerHTML = statusPill(s);
      const list = page.querySelector('.sp-feed-list');
      if (list) {
        list.innerHTML = feedItems(s);
        if (newest > had) list.querySelectorAll('li').forEach(li => { if (Number(li.dataset.at) > had) li.classList.add('is-new'); });
      }
      if (newest > had) {
        const g = page.querySelector('.sp-ghost');
        g.classList.remove('is-ping'); void g.offsetWidth; g.classList.add('is-ping');
      }
    }
    setTimeout(tick, 4000);
  };
  setTimeout(tick, 4000);
}
