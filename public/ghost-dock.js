// Spettro dock: a small Ghost on every page. It glows while Claude reads BlueGhost, and opens a panel of questions
// about the page you're on. A question is copied together with what's on the page (in the builder: the whole build),
// so Claude reads exactly what you see. Claude itself runs outside the site (Claude Code or the Claude app).
import { ghostSvg, personalPrompts, ago } from './spettro-ideas.js';

const LIVE_FOR = 10 * 60e3;
let ctx = null;          // set by a page that knows more about itself (the builder)
let deps = null;
let status = {};
let profile;             // undefined: not fetched yet; null: none

// A page can describe itself: { route, title, sub, icon, questions: [{ q, note }], attach: () => text }.
export function setGhostContext(c) { ctx = c; if (deps) refreshPanel(); }

const routeOf = () => (location.hash.replace(/^#\/?/, '').split(/[/?]/)[0] || '');
const hidden = () => ['claude'].includes(routeOf()) || /^#\/w\/spettro-/.test(location.hash);
const heading = () => {
  const h = document.querySelector('#app h1, main h1, #app h2, main h2');
  return h ? h.textContent.replace(/\s+/g, ' ').trim() : '';
};

// What the dock knows about the current page.
function pageContext() {
  const r = routeOf();
  if (ctx && ctx.route === r) return ctx;
  const title = heading();
  if (r === 'me') {
    return { title: 'Il tuo Guardiano', sub: 'Personaggi, statistiche e imprese', icon: '/favicon.svg',
      questions: (profile ? personalPrompts(profile, deps.img) : []).map(p => ({ q: p.q })), attach: () => '' };
  }
  if (r === 'd' && title) {
    const icon = document.querySelector('#app img')?.getAttribute('src');
    return { title, sub: 'Questa scheda', icon, attach: () => `Sto guardando la scheda di ${title} su BlueGhost: ${location.href}`,
      questions: [
        { q: `Vale la pena tenere ${title}? Che roll dovrei cercare?` },
        { q: `In che build funziona meglio ${title}?` },
        { q: `Ho già ${title} nel deposito, e con che perk?` },
        { q: `Come si ottiene ${title}?` },
      ] };
  }
  if (r === 'b') {
    return { title: 'Builder', sub: 'Scegli una sottoclasse per allegare la build', icon: '/favicon.svg', attach: () => '',
      questions: [{ q: 'Fammi una build con quello che ho nel deposito.' }, { q: 'Che sottoclasse va forte adesso per le incursioni?' }] };
  }
  return { title: title || 'BlueGhost', sub: 'Questa pagina', icon: '/favicon.svg', attach: () => (title ? `Sto guardando "${title}" su BlueGhost: ${location.href}` : ''),
    questions: [
      ...(title ? [{ q: `Spiegami cosa c'è in "${title}" e cosa mi conviene guardare.` }] : []),
      { q: 'Cosa mi conviene fare oggi?' },
      { q: 'Quanto mi manca per il prossimo titolo?' },
    ] };
}

// ---- builds Claude prepared ----
const SEEN = 'bg-claude-build-seen';
const seenAt = () => Number(localStorage.getItem(SEEN) || 0);
const isOpenNow = (b) => location.hash === b.hash;
const buildTitle = (b) => b.nome || [b.sottoclasse, b.classe].filter(Boolean).join(' · ') || 'Build di Claude';
const buildSub = (b) => [b.scelte ? `${b.scelte} scelte` : '', ...b.esotiche].filter(Boolean).join(' · ') || b.classe;
const openBuild = (b) => {
  localStorage.setItem(SEEN, String(b.at));
  if (!isOpenNow(b)) location.hash = b.hash;
  refreshPanel();
};
const buildCard = (b, where) => {
  const { esc } = deps, here = isOpenNow(b);
  return `<div class="bg-build bg-build-${where}">
    <span class="bg-build-ic" aria-hidden="true">${ghostSvg()}</span>
    <span class="bg-build-t"><em>${where === 'call' ? 'Claude ha preparato una build' : `Ultima build di Claude · ${ago(b.at)}`}</em>
      <b>${esc(buildTitle(b))}</b><small>${esc(buildSub(b))}${b.avvisi ? ` · ${b.avvisi} avvis${b.avvisi === 1 ? 'o' : 'i'}` : ''}</small></span>
    <span class="bg-build-act"><button type="button" class="bg-build-open"${here ? ' disabled' : ''}>${here ? 'Già aperta' : 'Apri nel builder'}</button>
      ${where === 'call' ? '<button type="button" class="bg-build-x" aria-label="Più tardi">×</button>' : ''}</span></div>`;
};
function refreshCall() {
  const b = status.build, call = root.querySelector('.bg-dock-call');
  const show = !!(b && b.at > seenAt() && panel.hidden && !isOpenNow(b));
  if (!show) { call.hidden = true; call.innerHTML = ''; return; }
  if (call.dataset.at !== String(b.at) || call.hidden) {
    call.dataset.at = String(b.at);
    call.innerHTML = buildCard(b, 'call');
    call.hidden = false;
    call.querySelector('.bg-build-open').onclick = () => openBuild(b);
    call.querySelector('.bg-build-x').onclick = () => { localStorage.setItem(SEEN, String(b.at)); refreshPanel(); };
  }
}

let root, panel, btn;
function refreshPanel() {
  if (!root) return;
  root.hidden = hidden();
  const live = !!(status.lastUse && Date.now() - status.lastUse < LIVE_FOR);
  root.classList.toggle('is-live', live);
  // Opening Claude's build by hand also counts as seen.
  if (status.build && isOpenNow(status.build) && status.build.at > seenAt()) localStorage.setItem(SEEN, String(status.build.at));
  refreshCall();
  if (panel.hidden) return;
  const { esc } = deps, c = pageContext();
  const attachText = c.attach?.() || '';
  panel.innerHTML = `<header class="bg-dock-head">
      <div><p>Spettro · Claude</p><h2>${live ? 'Claude è in ascolto' : 'Chiedi a Claude'}</h2>
      <small>${status.lastUse ? `Ultima richiesta ${ago(status.lastUse)}` : 'Claude non ha ancora chiesto niente'}</small></div>
      <button type="button" class="bg-dock-x" aria-label="Chiudi">×</button></header>
    ${status.build ? `<section class="bg-dock-sec">${buildCard(status.build, 'panel')}</section>` : ''}
    <section class="bg-dock-sec">
      <p class="bg-dock-label">Su questa pagina</p>
      ${attachText ? `<div class="bg-dock-ctx"><img src="${esc(c.icon || '/favicon.svg')}" alt=""><span><b>${esc(c.title)}</b><small>${esc(c.sub || '')}</small></span></div>` : ''}
      <div class="bg-dock-qs">${c.questions.map((x, i) => `<button type="button" class="bg-dock-q" data-q="${i}">${esc(x.q)}
        <em>${attachText ? 'Copia con ' + (c.route === 'b' ? 'la build' : 'la pagina') : 'Copia la domanda'}</em></button>`).join('')
        || '<p class="bg-dock-empty">Sto leggendo i tuoi dati…</p>'}</div>
    </section>
    <section class="bg-dock-sec"><p class="bg-dock-label">Ultime letture</p>
      ${(status.recent || []).length ? `<ul class="bg-dock-feed">${status.recent.slice(0, 3).map(r => `<li><span><b>${esc(r.title)}</b>${r.hint ? ` · ${esc(r.hint)}` : ''}</span><time>${ago(r.at)}</time></li>`).join('')}</ul>`
        : '<p class="bg-dock-empty">Quando Claude legge qualcosa da BlueGhost, compare qui.</p>'}</section>
    <footer class="bg-dock-foot"><span>Incolla la domanda in Claude Code o nell'app.</span><a href="#/claude">Collega Claude →</a></footer>`;
  panel.querySelector('.bg-dock-x').onclick = () => toggle(false);
  const open = panel.querySelector('.bg-build-open');
  if (open) open.onclick = () => { openBuild(status.build); toggle(false); };
  panel.querySelectorAll('.bg-dock-q').forEach(b => b.onclick = async () => {
    const q = c.questions[b.dataset.q].q, extra = c.attach?.() || '';
    const text = extra ? `${q}\n\n${extra}` : q;
    const ok = await navigator.clipboard?.writeText(text).then(() => true, () => false);
    b.classList.add('is-done');
    b.querySelector('em').textContent = ok ? 'Copiata · incollala in Claude' : 'Non riesco a copiare: selezionala a mano';
    setTimeout(() => { if (b.isConnected) { b.classList.remove('is-done'); b.querySelector('em').textContent = extra ? 'Copia con ' + (c.route === 'b' ? 'la build' : 'la pagina') : 'Copia la domanda'; } }, 2600);
  });
}

async function toggle(open = panel.hidden) {
  panel.hidden = !open;
  root.classList.toggle('is-open', open);
  btn.setAttribute('aria-expanded', String(open));
  if (open) {
    refreshPanel();
    if (profile === undefined) {
      profile = await deps.api('me/profile').catch(() => null);
      refreshPanel();
    }
    panel.querySelector('.bg-dock-q')?.focus({ preventScroll: true });
  }
}

async function poll() {
  if (document.visibilityState === 'visible' && !hidden()) {
    const next = await deps.api('mcp').catch(() => null);
    if (next) {
      const pinged = (next.recent?.[0]?.at || 0) > (status.recent?.[0]?.at || 0) && status.lastUse !== undefined;
      status = next;
      refreshPanel();
      if (pinged) { const g = root.querySelector('.sp-ghost'); g.classList.remove('is-ping'); void g.offsetWidth; g.classList.add('is-ping'); }
    }
  }
  setTimeout(poll, 8000);
}

export function mountGhostDock(d) {
  deps = d;
  root = document.createElement('div');
  root.className = 'bg-dock';
  root.innerHTML = `<div class="bg-dock-panel" role="dialog" aria-label="Chiedi a Claude" hidden></div>
    <div class="bg-dock-call" role="status" aria-live="polite" hidden></div>
    <div style="position:relative"><button type="button" class="bg-dock-btn" aria-label="Chiedi a Claude, il tuo Spettro" aria-expanded="false">${ghostSvg()}</button>
    <span class="bg-dock-hint">Chiedi al tuo Spettro</span></div>`;
  document.body.append(root);
  panel = root.querySelector('.bg-dock-panel');
  btn = root.querySelector('.bg-dock-btn');
  btn.onclick = () => toggle();
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !panel.hidden) { toggle(false); btn.focus(); } });
  document.addEventListener('pointerdown', e => { if (!panel.hidden && !root.contains(e.target)) toggle(false); });
  // New page: forget the old page's context, close the panel.
  window.addEventListener('hashchange', () => { if (ctx && ctx.route !== routeOf()) ctx = null; if (!panel.hidden) toggle(false); refreshPanel(); });
  refreshPanel();
  poll();
}
