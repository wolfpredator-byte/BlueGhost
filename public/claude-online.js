// Collegare Claude al sito online: indirizzo da aggiungere, passaggi e collegamenti attivi. Lo usano claude.js e spettro-ideas.js.
export function onlineBody(s, esc) {
  const code = `claude mcp add --transport http --scope user blueghost ${s.url}`;
  const when = (t) => new Date(t).toLocaleString('it-IT', { dateStyle: 'medium', timeStyle: 'short' });
  const list = s.grants?.length ? `<ul>${s.grants.map(g => `<li><b>${esc(g.client)}</b> · collegato ${esc(when(g.created))}${g.lastUse ? ` · usato ${esc(when(g.lastUse))}` : ''}
      <button class="btn-sm" data-revoke="${esc(g.id)}">Scollega</button></li>`).join('')}</ul>`
    : `<p class="muted">${s.user ? 'Nessun Claude collegato al tuo account.' : '<a href="#/me">Accedi con Bungie</a> per vedere e gestire i tuoi collegamenti.'}</p>`;
  return `<section class="panel"><h3>1 · Aggiungi BlueGhost a Claude</h3>
      <p>Una volta sola. Claude apre BlueGhost, accedi con Bungie e premi <b>Consenti</b>.</p>
      <h4>App Claude e claude.ai</h4>
      <p class="muted">Nelle impostazioni apri <b>Connettori</b>, scegli di aggiungere un connettore personalizzato e incolla questo indirizzo. Poi premi <b>Collega</b>.</p>
      <pre class="cl-code">${esc(s.url)}</pre><p><button class="btn-sm" data-text="${esc(s.url)}">Copia</button></p>
      <h4>Claude Code</h4>
      <p class="muted">Esegui il comando in un terminale, poi in Claude Code scrivi <code>/mcp</code>, scegli blueghost e fai l'accesso.</p>
      <pre class="cl-code">${esc(code)}</pre><p><button class="btn-sm" data-text="${esc(code)}">Copia</button></p></section>
    <section class="panel"><h3>2 · Prova a chiedere</h3>
      <ul><li>Cosa mi conviene fare oggi?</li><li>Fammi una build Vuoto con quello che ho nel deposito.</li><li>Quanto mi manca per il prossimo titolo?</li></ul></section>
    <section class="panel"><h3>I tuoi collegamenti</h3>${list}
      <p class="muted">Quello che Claude legge entra nella conversazione, quindi arriva ad Anthropic. Può solo leggere: per equipaggiare ti dà un link al builder e confermi tu. I token di Bungie restano nel sito.</p></section>`;
}

export function wireOnline(root, again) {
  root.querySelectorAll('[data-text]').forEach(b => { b.onclick = async () => {
    const ok = await navigator.clipboard?.writeText(b.dataset.text).then(() => true, () => false);
    b.textContent = ok ? 'Copiato' : 'Copia a mano dal riquadro';
  }; });
  root.querySelectorAll('[data-revoke]').forEach(b => { b.onclick = async () => {
    b.disabled = true;
    const res = await fetch('/api/mcp/revoke', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: b.dataset.revoke }) }).catch(() => null);
    if (res?.ok) return again();
    b.disabled = false;
    b.textContent = 'Non riuscito, riprova';
  }; });
}
