// La collezione dentro le pagine di Equipaggiamento. Senza accesso Armi, Armature, Sottoclassi ed Estetica mostrano tutto e basta;
// con l'accesso dicono anche cosa hai sbloccato, e ?mostra=ok o ?mostra=no tiene solo quello che hai o che ti manca.
const ITEM = '#/d/DestinyInventoryItemDefinition/';

// Cosa ha sbloccato il giocatore in una sezione (null senza accesso né profilo di prova).
// Si tiene per qualche minuto: passando da una pagina all'altra non si richiede il profilo.
const kept = new Map();
export function ownedIn(api, sec) {
  const hit = kept.get(sec);
  if (hit && Date.now() - hit.at < 300e3) return hit.data;
  const data = readOwned(api, sec);
  kept.set(sec, { at: Date.now(), data });
  data.then(d => { if (!d) kept.delete(sec); });
  return data;
}
async function readOwned(api, sec) {
  const me = await api('me').catch(() => null);
  if (!me?.user && !me?.demo) return null;
  const d = await api(`me/owned?sezione=${sec}`).catch(() => null);
  return d && { owned: new Set(d.owned), unknown: new Set(d.unknown), total: d.total, got: d.got, by: d.by || {}, demo: d.demo, where: (id) => d.sources?.[d.from?.[id]] || '' };
}

export const MODES = ['ok', 'no'];
// Quante voci mostra una pagina in quel modo: n = [sbloccate, totale che Bungie segna], all = tutte le voci.
export const inMode = (mode, n, all) => (mode === 'ok' ? n?.[0] : mode === 'no' ? n && n[1] - n[0] : all) ?? 0;
// Tiene solo le voci del modo scelto. Quelle che Bungie non segna stanno solo in "Tutto".
export const keeper = (own, mode) => (id) => !own || !mode || (mode === 'ok' ? own.owned.has(String(id)) : !own.owned.has(String(id)) && !own.unknown.has(String(id)));
// Il selettore Tutte / Sbloccate / Mancanti con i numeri. href(mode) dà l'indirizzo di ogni voce.
export const modeNav = (mode, n, fmt, href, fem = true) => {
  const e = fem ? 'e' : 'i';
  return `<nav class="mp-seg cm-seg" aria-label="Cosa mostrare">${[['', `Tutt${e}`], ['ok', `Sbloccat${e}`, n.ok], ['no', 'Mancanti', n.no]].map(([v, l, c]) =>
    `<a href="${href(v)}" data-k="mostra:${v}" ${v === mode ? 'aria-current="true"' : ''}>${l}${c != null ? ` <b>${fmt(c)}</b>` : ''}</a>`).join('')}</nav>`;
};

// La riga dei numeri nell'intestazione: "747 su 1.829 sbloccati" con la barra sottile.
export const progress = (own, fmt) => own && own.total
  ? `<p class="cm-tot"><b>${fmt(own.got)}</b> su ${fmt(own.total)} sbloccati<i style="--p:${Math.round(own.got / own.total * 100)}%"></i></p>` : '';

// Dove porta una fonte, quando il sito ha la pagina giusta: i venditori, o la ricerca del nome tra virgolette (incursioni, trionfi…).
const VENDORS = /Everversum|X[ûu]r|Banshee|Zavala|Shaxx|Saladin|Ada-1|Saint-14|Vagabondo|Ikora|Rahool|venditor|negozio/i;
export const whereLink = (text) => {
  const named = /["“«]([^"”»]+)["”»]/.exec(text)?.[1];
  return named ? [`#/search?q=${encodeURIComponent(named)}`, `Apri ${named}`] : VENDORS.test(text) ? ['#/venditori', 'Vai ai venditori'] : null;
};
// Il riquadro "Dove si ottiene" di una scheda; acceso quando a chi ha fatto l'accesso manca.
export const whereBox = (text, esc, missing = false) => {
  const to = whereLink(text);
  return `<div class="cm-where ${missing ? 'miss' : ''}"><b>${missing ? 'Da sbloccare: ecco dove' : 'Dove si ottiene'}</b><p>${text ? esc(text) : 'Bungie non indica dove si ottiene.'}</p>${to ? `<a href="${esc(to[0])}">${esc(to[1])}</a>` : ''}</div>`;
};

// Segna ogni oggetto della pagina, anche quelli che arrivano dopo (pannelli che si aprono, la parete degli shader), e sotto ciò che
// manca scrive dove si ottiene. Con quiet (il filtro "Mancanti") niente si spegne: resta solo la fonte.
export function markOwned(root, own, quiet = false) {
  if (!root || !own) return;
  if (!quiet) root.classList.add('cm');
  const idOf = (el) => el.dataset.id || (el.getAttribute('href') || '').split(ITEM)[1]?.split(/[?#]/)[0];
  const mark = (scope) => scope.querySelectorAll(`a[href^="${ITEM}"], [data-id]`).forEach(el => {
    const id = idOf(el);
    if (!id || own.unknown.has(id) || !el.querySelector("img")) return;
    el.classList.toggle('cm-miss', !own.owned.has(id));
    el.classList.toggle('cm-own', own.owned.has(id));
    const text = !own.owned.has(id) && own.where(id);
    if (!text) return;
    if (!el.title) el.title = `${el.querySelector('b')?.textContent || ''}${el.querySelector('b') ? '. ' : ''}Dove si ottiene: ${text}`;
    const tag = el.matches('.wl-gun, .ws-gun') ? el.querySelector('.wl-tag, .ws-tag') : el.matches('.we-rack a') ? el.querySelector(':scope > span') : null;
    if (tag && !tag.querySelector('.cm-src')) tag.append(Object.assign(document.createElement('small'), { className: 'cm-src', textContent: text }));
  });
  mark(root);
  let queued = false;
  new MutationObserver(() => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; if (root.isConnected) mark(root); }); })
    .observe(root, { childList: true, subtree: true });
}
