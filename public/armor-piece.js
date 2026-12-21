// Pagina di un pezzo d'armatura (da viewDetail in app.js): si apre come la vetrina della classe, poi le sezioni scorrono come gli scaffali.
import { SEZIONI } from './weapons-ideas.js';

const MODS = '590099826', TRAITS = '3154740035';
const cap = (s) => s.charAt(0).toLocaleUpperCase('it') + s.slice(1);

// ---------- parti comuni a pezzi d'armatura e armi ----------
export const heroHtml = ({ esc, img, ARROW }, { def, name, back, all, kind, perk, rack }) => `<section class="ap-hero">${def.screenshot ? `<img class="ap-art" src="${img(def.screenshot)}" alt="">` : ''}
  <div class="ap-line"><a class="wx-back" href="${esc(back.href)}">${ARROW} ${esc(back.label)}</a><a class="ap-all" href="${esc(all.href)}">${esc(all.label)}</a></div>
  <div class="wv-info"><div class="wv-kind ap-kind"><i></i>${kind}</div><h1>${esc(name)}</h1>${def.flavorText ? `<p class="wv-flavor">${esc(def.flavorText)}</p>` : ''}${perk}</div>${rack}</section>`;

export const rowsHtml = (rows) => rows.filter(Boolean).map(c => `<section class="ap-row"><div class="ap-say"><h2>${c.title}</h2><p>${c.say}</p></div><div class="ap-body">${c.body}</div></section>`).join('');

export const loreHtml = ({ esc }, item) => `<div class="ap-lore"><p>${esc(item.lore.text)}</p><button type="button" class="ap-more">Leggi tutto</button></div>`;

export function whereHtml({ esc, fmt, defLink }, item) {
  const source = item.collectible?.source?.replace(/^Fonte:\s*/, '').replace(/^./, c => c.toUpperCase());
  const others = (item.variants || []).filter(v => !v.redacted);
  return `${source ? `<p class="ap-src">${esc(source)}</p>` : ''}${item.season?.name ? `<p class="ap-vers">${esc(item.season.name)}</p>` : ''}${others.length ? `<p class="ap-vers">Esiste in ${fmt(others.length + 1)} versioni: ${others.map((v, i) => `<a href="${defLink(v.tbl, v.id)}">versione ${i + 2}</a>`).join(', ')}.</p>` : ''}
    <details class="ap-notes"><summary>Dove compare nel gioco<i class="nav-chev"></i></summary><div id="usedBy"></div><div id="sameHash"></div></details>`;
}

export function wirePiece(root) {
  root.querySelectorAll('[data-seg]').forEach(b => { b.onclick = () => {
    root.querySelectorAll('[data-seg]').forEach(o => o.setAttribute('aria-selected', o === b));
    root.querySelectorAll('[data-pane]').forEach(p => { p.hidden = p.dataset.pane !== b.dataset.seg; });
  }; });
  const more = root.querySelector('.ap-more'), text = more?.previousElementSibling;
  if (!more) return;
  if (text.scrollHeight <= text.clientHeight + 4) { more.parentElement.classList.add('open'); more.remove(); return; }
  more.onclick = () => { const open = more.parentElement.classList.toggle('open'); more.textContent = open ? 'Riduci' : 'Leggi tutto'; };
}

// Voci collegate: senza nome servono solo a chi sviluppa; il lore è già nella pagina.
export async function loadLinked({ api, card, DEV, ITEM_TBL }, root, id, item) {
  const same = (await api(`lookup/${id}`)).filter(e => e.tbl !== ITEM_TBL && (DEV || (e.name && !(item.lore && e.tbl === 'DestinyLoreDefinition'))));
  if (same.length) root.querySelector('#sameHash').innerHTML = `<h4>Voci collegate</h4><div class="cards">${same.map(card).join('')}</div>`;
}

// ---------- pezzo d'armatura ----------
export async function viewArmorPiece(id, { def, refs, item }, params, ctx) {
  const { $app, api, esc, img, fmt, ITEM_TBL, TIER_COLORS, sockKey, pickable, clarityText, CLARITY_CREDIT, kwChip, card, wireCalc, loadUsedBy, compendiumPanel, clarityPanel, jsonTree, DEV, stale } = ctx;
  const cls = SEZIONI.armature.groups[def.classType];
  const looks = await findLooks();
  if (stale()) return;

  const name = def.displayProperties?.name || `#${id}`, type = def.itemTypeDisplayName || 'Armatura', tier = def.inventory || {};
  const cats = Object.fromEntries((item.sockets || []).map(c => [String(c.categoryHash), c]));
  const traits = cats[TRAITS]?.sockets || [];
  const perkSock = traits.find(s => s.plugs?.length === 1 && s.initial), perk = perkSock?.plugs[0];
  const kinds = traits.find(s => s.describe)?.plugs || [], rolls = traits.filter(s => s.roll).map(s => s.roll);
  const range = (r) => r ? `${fmt(r.min)}–${fmt(r.max)}` : '';
  const typeHref = `#/s/armature?${new URLSearchParams({ tab: 'armature', typeName: type, ...(cls ? { cls: cls.id } : {}) })}`;

  const perkLine = perk ? `<div class="wv-perk ap-perk"><img src="${img(perk.icon)}" alt=""><span><b>${esc(perk.name)}</b><span>${esc(perk.description)}</span></span></div>` : '';
  const rack = looks.length < 2 ? '' : `<nav class="wv-rack" aria-label="Aspetti">${looks.map((l, i) => `<button type="button" data-look="${esc(img(l.image))}" aria-pressed="${!i}">
      <img src="${img(l.image)}" alt=""><b>${esc(l.name)}</b><small>${i ? 'Decoro' : 'Aspetto originale'}</small></button>`).join('')}</nav>`;

  const synergy = item.keywords?.length ? `<div class="ap-syn"><b>Sinergie</b><div class="tags">${item.keywords.map(kwChip).join('')}</div></div>` : '';
  const community = perk?.clarity ? `<details class="ap-notes"><summary>Numeri della community, in inglese<i class="nav-chev"></i></summary>${clarityText(perk.clarity)}${CLARITY_CREDIT}</details>` : '';
  const extra = `${clarityPanel(item.clarity)}${compendiumPanel([...(item.compendium || []), ...(perk?.compendium || []), ...(item.set?.compendium || [])])}`;
  const setHtml = item.set ? `<div class="ap-set">${item.set.perks.map(p => `<div class="wv-perk ap-perk"><img src="${img(p.icon)}" alt=""><span><b>${fmt(p.count)} pezzi: ${esc(p.name)}</b><span>${esc(p.description)}</span></span></div>`).join('')}
      ${item.set.items.length ? `<div class="cards">${item.set.items.map(card).join('')}</div>` : ''}</div>` : '';

  const archetypes = !kinds.length ? '' : `<div class="ap-kinds">${kinds.map(p => {
    const [, a] = /primaria: (.+)/.exec(p.description) || [], [, b] = /secondaria: (.+)/.exec(p.description) || [], s = traits.find(x => x.describe);
    return `<button type="button" class="ap-kindcard" data-s="${sockKey(s)}" data-h="${p.hash}" aria-pressed="false" title="${esc(p.description.split('\n')[0])}">
      <span class="ap-kh"><img src="${img(p.icon)}" alt=""><b>${esc(p.name)}</b></span>${a ? `<span class="ap-stat"><b>${esc(cap(a))}</b>${b ? `, poi ${esc(b)}` : ''}</span>` : ''}</button>`;
  }).join('')}</div>`;

  // I gruppi di mod non hanno un nome nei dati: si ricava dal tipo dei loro pezzi.
  const modName = (s) => {
    const t = s.plugs.map(p => /- (.+)$/.exec(p.type || '')?.[1]).find(Boolean);
    return !t ? 'Potenziamento' : t !== 'Generale' ? t : s.plugs.some(p => /^Calibrazione/.test(p.name)) ? 'Calibrazione' : 'Statistiche';
  };
  const modSocks = (cats[MODS]?.sockets || []).filter(s => pickable(item, s));
  const mods = !modSocks.length ? '' : `<div class="ap-mods"><div class="ap-modbar"><div class="ap-seg" role="tablist" aria-label="Tipo di modifica">${modSocks.map((s, i) => `<button type="button" role="tab" data-seg="${i}" aria-selected="${!i}">${esc(modName(s))}</button>`).join('')}</div>
      <p class="ap-sum" id="calcSum"></p><label hidden><input type="checkbox" id="calcEnh"></label></div>
      ${modSocks.map((s, i) => `<div class="ap-modlist" data-pane="${i}" ${i ? 'hidden' : ''}>${s.count > 1 ? `<p class="ap-hint">Puoi montarne ${fmt(s.count)}.</p>` : ''}${s.plugs.map(p => `<button type="button" class="ap-mod" data-s="${sockKey(s)}" data-h="${p.hash}" aria-pressed="false" title="${esc(p.description || '')}">
        <img loading="lazy" src="${img(p.icon)}" alt=""><span><b>${esc(p.name)}</b><small>${esc(p.description || '')}</small></span></button>`).join('')}</div>`).join('')}</div>`;

  const points = rolls.length === 3 ? ` La prima statistica vale ${range(rolls[0])} punti, la seconda ${range(rolls[1])}. La terza è casuale, ${range(rolls[2])}.` : '';
  const chapters = [
    (synergy || community || extra) && { title: 'Come funziona', say: 'Con cosa si combina, e i numeri precisi.', body: synergy + community + extra },
    item.set && { title: 'Il set', say: `${esc(item.set.name)}: più pezzi indossi, più ottieni.`, body: setHtml },
    archetypes && { title: 'Statistiche', say: `Ogni copia segue uno di questi modelli.${points}`, body: archetypes },
    mods && { title: 'Modifiche', say: 'Scegli cosa montare e guarda la somma.', body: mods },
    item.lore && { title: 'La storia', say: item.lore.subtitle ? esc(item.lore.subtitle) : 'Dal libro di questo pezzo.', body: loreHtml(ctx, item) },
    { title: 'Dove si trova', say: 'Come ottenerlo.', body: whereHtml(ctx, item) },
    DEV && { title: 'Tutti i dati', say: `Hash <span class="mono">${esc(id)}</span>`, body: `<div class="json">${jsonTree(def, refs)}</div>` },
  ];

  $app.innerHTML = `<div class="wx ap" style="--el:${cls?.color || '#6fc3ff'};--tier:${TIER_COLORS[tier.tierType] || 'var(--line2)'}">
    ${heroHtml(ctx, { def, name, rack, perk: perkLine,
      back: { href: `#/s/armature${cls ? `/${cls.slug}` : ''}`, label: cls?.name || 'Armature' },
      all: { href: typeHref, label: 'Tutti i pezzi di questo tipo' },
      kind: esc([type, tier.tierTypeName?.toLowerCase(), cls?.name].filter(Boolean).join(', ')) })}
    ${rowsHtml(chapters)}</div>`;
  const root = $app.querySelector('.ap');
  wire();

  function wire() {
    root.querySelectorAll('[data-look]').forEach(b => { b.onclick = () => {
      root.querySelectorAll('[data-look]').forEach(o => o.setAttribute('aria-pressed', o === b));
      const old = root.querySelector('.ap-art'), im = new Image();
      im.className = 'ap-art'; im.alt = ''; im.onload = () => old.replaceWith(im); im.src = b.dataset.look;
    }; });
    wirePiece(root);
    // Il perk c'è sempre: fuori dal calcolo, che riguarda solo ciò che si sceglie.
    if (mods) wireCalc({ ...item, sockets: item.sockets.map(c => ({ ...c, sockets: c.sockets.filter(s => s !== perkSock) })) }, `/d/${ITEM_TBL}/${id}`, params);
    loadUsedBy(ITEM_TBL, id, 60);
    loadLinked(ctx, root, id, item);
  }

  // L'aspetto originale e i decori fatti per questo pezzo, riconosciuti dal nome citato nella loro descrizione.
  async function findLooks() {
    const own = { name: def.displayProperties?.name, image: def.screenshot };
    if (!cls || def.inventory?.tierType !== 6) return [own];
    const { rows } = await api(`section/estetica?${new URLSearchParams({ tab: 'ornamenti', cls: cls.id, tier: 6, limit: 500 })}`);
    const mine = own.name.toLowerCase();
    return [own, ...rows.filter(o => {
      const t = /aspetto (?:di |del |della |dello |dell['’]|dei |degli |delle |d['’])(.+?)\.(?: |$)/i.exec(o.description || '')?.[1]?.toLowerCase();
      return t && o.image && (mine.endsWith(t) || t.endsWith(mine));
    })].slice(0, 6);
  }
}
