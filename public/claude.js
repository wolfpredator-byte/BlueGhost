// Pagina "Claude come Spettro": collega BlueGhost a Claude con il server MCP locale (server/mcp.js).
import { onlineBody, wireOnline } from './claude-online.js';

export function createClaude({ $app, api, esc }) {
  async function view(error = '') {
    const s = await api('mcp');
    const head = `<h1 class="page-title">Claude come Spettro</h1>
      <p class="muted">Se usi Claude, può leggere il database, i tuoi personaggi e il deposito da BlueGhost e ragionarci con te: build, roll da tenere, cosa fare oggi, cosa manca per un titolo.</p>`;
    if (!s.local && s.url) { $app.innerHTML = head + onlineBody(s, esc); wireOnline($app, () => view()); return; }
    if (!s.local) { $app.innerHTML = `${head}<div class="empty">Per ora funziona solo dal computer dove gira BlueGhost.</div>`; return; }
    const code = `claude mcp add --scope user blueghost -- node "${s.script}"`;
    const json = JSON.stringify({ mcpServers: { blueghost: { command: 'node', args: [s.script] } } }, null, 2);
    $app.innerHTML = `${head}${error ? `<div class="error">${esc(error)}</div>` : ''}
      <section class="panel"><h3>1 · Il tuo account</h3>
        ${s.linked ? `<p><span class="tag ok">Collegato</span> ${s.active ? 'Claude può leggere il tuo profilo.' : 'Adesso però serve di nuovo l\'accesso: <a href="#/me">accedi con Bungie</a>.'}</p>` : ''}
        ${!s.user ? (s.linked ? '' : '<p><a href="#/me">Accedi con Bungie</a>, poi torna qui. Senza account Claude può comunque usare il database.</p>')
          : s.mine ? '' : `<p>${s.linked ? 'È collegato un altro account. ' : ''}Vuoi che Claude legga il profilo di <b>${esc(s.user)}</b>?</p><p><button class="btn" id="clLink">Collega il mio account</button></p>`}
        ${s.linked ? '<p><button class="btn-sm" id="clUnlink">Scollega</button></p>' : ''}
        <p class="muted">Quello che Claude legge entra nella conversazione, quindi arriva ad Anthropic. Può solo leggere: per equipaggiare ti dà un link al builder e confermi tu. I token di Bungie restano nel sito.</p></section>
      <section class="panel"><h3>2 · Aggiungi BlueGhost a Claude</h3>
        <p>Basta uno dei due, una volta sola.</p>
        <h4>Claude Code</h4><p class="muted">Esegui questo comando in un terminale, poi apri una nuova sessione.</p>
        <pre class="cl-code">${esc(code)}</pre><p><button class="btn-sm" data-copy="code">Copia</button></p>
        <h4>App Claude</h4><p class="muted">Impostazioni → Sviluppatore → Modifica configurazione. Se il file ha già <code>mcpServers</code>, aggiungi solo la voce <code>blueghost</code>. Poi riavvia l'app.</p>
        <pre class="cl-code">${esc(json)}</pre><p><button class="btn-sm" data-copy="json">Copia</button></p></section>
      <section class="panel"><h3>3 · Prova a chiedere</h3>
        <ul><li>Cosa mi conviene fare oggi?</li><li>Fammi una build Vuoto con quello che ho nel deposito.</li><li>Quali cannoni portatili ho con un buon roll per le incursioni?</li><li>Quanto mi manca per il prossimo titolo?</li></ul>
        <p class="muted">BlueGhost deve restare acceso mentre parli con Claude.${s.lastUse ? ` Ultima richiesta di Claude: ${esc(new Date(s.lastUse).toLocaleString('it-IT'))}.` : ' Claude non ha ancora chiesto niente da quando il sito è acceso.'}</p></section>`;
    const act = (what) => async () => {
      const res = await fetch(`/api/mcp/${what}`, { method: 'POST' }).catch(() => null);
      view(res?.ok ? '' : (await res?.json().catch(() => null))?.error || 'Il sito non risponde.');
    };
    const link = document.getElementById('clLink'), unlink = document.getElementById('clUnlink');
    if (link) link.onclick = act('link');
    if (unlink) unlink.onclick = act('unlink');
    $app.querySelectorAll('[data-copy]').forEach(b => { b.onclick = async () => {
      const ok = await navigator.clipboard?.writeText(b.dataset.copy === 'code' ? code : json).then(() => true, () => false);
      b.textContent = ok ? 'Copiato' : 'Copia a mano dal riquadro';
    }; });
  }
  return { view: () => view() };
}
