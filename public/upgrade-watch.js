// Avvisi sulle armature nuove: quando ne arriva una, si riguardano le build salvate e si dice se adesso arrivano più vicino al loro
// traguardo iniziale (tg nell'indirizzo, altrimenti t), con quali cambi. Si controllano solo i pezzi mai visti prima da questo browser:
// la prima volta si prende nota di quello che c'è e non si avvisa di niente.
import { ARMOR_SLOTS } from './armor-optimizer.js';

const SEEN = 'bg-armor-seen', NOTICES = 'bg-upgrades', LAST = 'bg-guide-last', MAX_BUILDS = 15;
const STATS = ['Armi', 'Salute', 'Classe', 'Granata', 'Super', 'Corpo a corpo'];
const PIECE = { helmet: 'l\'elmo', arms: 'i guanti', chest: 'la corazza', legs: 'i gambali', classItem: 'l\'oggetto di classe' };
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* memoria del browser piena o spenta: si rinuncia all'avviso */ } };

/** L'ultima build della creazione guidata con le armature scelte si controlla anche se non è ancora salvata. */
export const rememberBuild = (b) => write(LAST, b);

// Quello che serve all'ottimizzatore, ricavato dall'indirizzo di una build. null se non ha obiettivi o cinque armature.
async function specOf(q, armor, { get, ITEM_TBL, ARMOR_STATS }) {
  const p = new URLSearchParams(q), P = (k) => p.get(k) || '', nums = (k) => P(k).split('.').filter(Boolean).map(Number);
  const targets = /^\d+(\.\d+){5}$/.test(P('tg')) ? nums('tg') : /^\d+(\.\d+){5}$/.test(P('t')) ? nums('t') : null;
  const ids = P('a').split('.'), mine = armor.filter(x => ids.includes(x.instanceId)), cls = Number(P('c'));
  if (!targets?.some(Boolean) || mine.length !== 5 || P('xo') === 'none') return null;
  const data = await get(`builder?cls=${cls}`), sub = P('s') ? (await get(`def/${ITEM_TBL}/${P('s')}`)).item : null;
  const on = new Set((P('p').match(/:[\d.]+/g) || []).flatMap(x => x.slice(1).split('.')));
  const plugs = [...new Map((sub?.sockets || []).flatMap(c => c.sockets).flatMap(x => x.plugs).map(x => [x.hash, x])).values()].filter(x => on.has(x.hash));
  const exo = data.exoticArmor.find(e => e.id === P('x'))?.name;
  return { cls, current: mine.map(x => x.instanceId), opts: {
    targets, order: /^[0-5]{6}$/.test(P('o')) ? [...P('o')].map(Number) : null, bonus: ARMOR_STATS.map(h => plugs.reduce((a, x) => a + (x.stats?.[h] || 0), 0)),
    exoticName: exo && armor.some(x => x.name === exo) ? exo : null, spirits: P('y').split('.').filter(Boolean), tuning: data.tuning, grown: P('h') === '1', autoMods: P('am') !== '1',
    used: Object.fromEntries(ARMOR_SLOTS.map((s, i) => [s, (P('d').split('-')[i] || '').split('.').reduce((a, h) => a + (data.mods[s].find(m => m.hashes.includes(h))?.cost || 0), 0)])),
    sets: Object.fromEntries(P('b').split(',').filter(Boolean).map(x => x.split(':')).map(([h, n]) => [h, Number(n)])),
    ...(nums('tm').length === 6 ? { maxes: nums('tm') } : {}), ignore: new Set(nums('i')), excluded: new Set(P('e').split('.').filter(Boolean)), locked: new Set(P('f').split('.').filter(Boolean)) } };
}

export function createUpgradeWatch(ctx) {
  const { esc, img, api, ownedArmorOf, builds } = ctx, cache = new Map();
  const get = (p) => { if (!cache.has(p)) cache.set(p, api(p).catch(e => { cache.delete(p); throw e; })); return cache.get(p); };
  let worker = null, asked = 0, busy = false, lastProfile = null;
  const compare = (armor, opts, current) => new Promise((done) => {
    worker ||= new Worker('/upgrade-worker.js', { type: 'module' });
    const id = ++asked, w = worker, on = (e) => { if (e.data.id === id) { w.removeEventListener('message', on); done(e.data.r); } };
    w.addEventListener('message', on);
    w.onerror = () => { worker = null; done(null); };
    w.postMessage({ id, armor, opts, current });
  });

  /** Da chiamare con ogni profilo appena letto. */
  async function check(profile) {
    if (!profile || busy || profile === lastProfile) return;
    busy = true; lastProfile = profile;
    try {
      const armor = [0, 1, 2].map(c => ownedArmorOf(profile, c)), all = [...new Map(armor.flat().map(p => [p.instanceId, p])).values()];
      const key = `${SEEN}:${profile.name || ''}`, seen = read(key, null), now = Object.fromEntries(all.map(p => [p.instanceId, p.base.reduce((a, x) => a + x, 0)]));
      // Nuovo è anche un pezzo che hai già e che nel frattempo è cresciuto (capolavoro).
      const fresh = new Set(all.filter(p => !seen || seen[p.instanceId] == null || now[p.instanceId] > seen[p.instanceId]).map(p => p.instanceId));
      if (seen && fresh.size) {
        const last = read(LAST, null), list = [...(last ? [{ ...last, last: true }] : []), ...await builds().catch(() => [])].slice(0, MAX_BUILDS), notices = read(NOTICES, []), done = new Set();
        for (const b of list) {
          const q = String(b.q || '').replace(/^\?/, ''), cls = Number(new URLSearchParams(q).get('c')), pool = armor[cls];
          if (!pool || !pool.some(p => fresh.has(p.instanceId))) continue;
          const spec = await specOf(q, pool, { ...ctx, get }).catch(() => null);
          if (!spec || done.has(spec.current.join())) continue; // la build della guida e la stessa salvata: un avviso solo
          done.add(spec.current.join());
          // Al Worker solo quello che serve al calcolo.
          const slim = pool.map(({ instanceId, name, icon, slot, tierType, gearTier, base, grow, tuning, set, energy, perks }) => ({ instanceId, name, icon, slot, tierType, gearTier, base, grow, tuning, set: set && { hash: set.hash }, energy, perks: slot === 'classItem' ? perks : [] }));
          const r = await compare(slim, spec.opts, spec.current);
          if (!r || !r.swaps.some(s => fresh.has(s.in.instanceId))) continue;
          const id = b.id || b.name, i = notices.findIndex(n => n.id === id); if (i >= 0) notices.splice(i, 1);
          notices.unshift({ id, name: b.name, q, reached: r.reached, gains: r.gains, losses: r.losses, swaps: r.swaps.map(s => ({ slot: s.slot, name: s.in.name, icon: s.in.icon, tier: s.in.gearTier || 0, isNew: fresh.has(s.in.instanceId) })) });
        }
        write(NOTICES, notices.slice(0, 5));
      }
      write(key, now);
      draw();
    } finally { busy = false; }
  }

  // ---------- avviso ----------
  let box = null;
  const drop = (id) => { write(NOTICES, read(NOTICES, []).filter(n => n.id !== id)); draw(); };
  function draw() {
    const list = read(NOTICES, []), n = list[0];
    if (!n) { box?.remove(); box = null; return; }
    if (!box) { box = document.createElement('section'); box.className = 'up-note'; box.setAttribute('role', 'status'); box.setAttribute('aria-live', 'polite'); document.body.append(box); }
    const parts = n.swaps.map(s => PIECE[s.slot]), what = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} e ${parts.at(-1)}` : parts[0];
    const to = new URLSearchParams(n.q);
    box.innerHTML = `<small>Armatura nuova${list.length > 1 ? ` · 1 di ${list.length}` : ''}</small><b>${n.reached ? 'Ora arrivi al traguardo' : 'Ora ti avvicini al traguardo'}: ${esc(n.name)}</b>
      <p>Cambia ${what}: ${n.gains.map(g => `${STATS[g.i]} da ${g.from} a ${g.to}${g.to < g.target ? ` su ${g.target}` : ''}`).join(', ')}.${n.losses?.length ? ` In cambio scendono ${n.losses.map(g => `${STATS[g.i]} da ${g.from} a ${g.to}`).join(', ')}, che per questa build contano meno.` : ''}</p>
      <ul>${n.swaps.map(s => `<li><img src="${esc(img(s.icon))}" alt=""><span>${esc(s.name)}${s.isNew ? ' <em>nuova</em>' : ''}</span></li>`).join('')}</ul>
      <div><a class="btn" href="#/b-guida?passo=stat&${esc(to.toString())}">Vedi il cambio</a><button type="button" class="btn-sm">Non ora</button></div>`;
    box.querySelector('a').onclick = () => drop(n.id);
    box.querySelector('button').onclick = () => drop(n.id);
  }
  draw();
  return { check };
}
