// Pezzi dei negozi usati dalla pagina Venditori (market.js): l'elenco delle vetrine e il collegamento dell'account del sito.
// I dati arrivano da /api/negozi (server/shops.js): li legge il sito con un accesso suo, quindi li vede anche chi non entra.
// Xûr c'è sempre: senza l'accesso del sito si usa quello che Bungie dice a tutti.
export function allShops(d, data, xur) {
  const list = data?.shops || [], mine = list.find(s => s.id === 'xur');
  const x = xur && { id: 'xur', name: 'Xûr', icon: '', change: xur.change, away: !xur.here, items: xur.here ? mine?.items || xur.items : [] };
  return [...(x ? [x] : []), ...list.filter(s => s.id !== 'xur')];
}

// Collegamento dell'account del sito: lo vede solo il proprietario.
export const owner = (o, err, esc) => !o && !err ? '' : `<section class="panel sh-owner">${err ? `<div class="error">${esc(err)}</div>` : ''}${o ? `<h3>Account dei negozi</h3>
  <p>${o.linked ? 'Collegato. Il sito legge le vetrine da solo dopo ogni reset. È separato dal tuo accesso: uscire dal sito non lo scollega.'
    : `${o.lost ? 'Bungie non accetta più il collegamento: va rifatto. ' : ''}Collega il tuo account e tutti vedranno i negozi, anche senza accesso. Il sito legge solo personaggi, attività e vetrine; ai visitatori mostra solo cosa si vende. Resta separato dal tuo accesso personale.`}</p>
  ${o.error ? `<p class="muted">Ultima lettura non riuscita: ${esc(o.error)}</p>` : ''}
  <p>${o.linked ? '<button class="btn-sm" type="button" data-unlink>Scollega</button>' : '<a class="btn" href="/auth/negozi">Collega l’account dei negozi</a>'}</p>` : ''}</section>`;
