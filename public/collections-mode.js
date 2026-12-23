// Collezioni con le pagine vere: #/collezioni-idee/armi, /armature e /estetica aprono Armi, Armature ed Estetica
// in "modo collezione". La pagina resta la stessa; sopra si vede cosa hai sbloccato e cosa ti manca.
const ITEM = '#/d/DestinyInventoryItemDefinition/';

// Cosa ha sbloccato il giocatore in una sezione (null senza accesso né profilo di prova).
export async function ownedIn(api, sec) {
  const me = await api('me').catch(() => null);
  if (!me?.user && !me?.demo) return null;
  const d = await api(`me/owned?sezione=${sec}`).catch(() => null);
  return d && { owned: new Set(d.owned), unknown: new Set(d.unknown), total: d.total, got: d.got, demo: d.demo };
}

// La riga dei numeri nell'intestazione: "747 su 1.829 sbloccati" con la barra sottile.
export const progress = (own, fmt) => own && own.total
  ? `<p class="cm-tot"><b>${fmt(own.got)}</b> su ${fmt(own.total)} sbloccati<i style="--p:${Math.round(own.got / own.total * 100)}%"></i></p>` : '';

// Segna ogni oggetto della pagina, anche quelli che arrivano dopo (pannelli che si aprono, la parete degli shader).
export function markOwned(root, own) {
  if (!root || !own) return;
  root.classList.add('cm');
  const idOf = (el) => el.dataset.id || (el.getAttribute('href') || '').split(ITEM)[1]?.split(/[?#]/)[0];
  const mark = (scope) => scope.querySelectorAll(`a[href^="${ITEM}"], [data-id]`).forEach(el => {
    const id = idOf(el);
    if (!id || own.unknown.has(id) || !el.querySelector("img")) return;
    el.classList.toggle('cm-miss', !own.owned.has(id));
    el.classList.toggle('cm-own', own.owned.has(id));
  });
  mark(root);
  let queued = false;
  new MutationObserver(() => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; if (root.isConnected) mark(root); }); })
    .observe(root, { childList: true, subtree: true });
}
