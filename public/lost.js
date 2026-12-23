// Oggetti smarriti, in cima al deposito: si scelgono con un clic e si ritirano con lo stesso piano da confermare del builder.
export function drawLost(el, p, { esc, img, equipFlow }) {
  const chars = p.characters.filter(c => c.lost?.items.length);
  el.innerHTML = chars.map(c => {
    const { items, size } = c.lost, free = items.filter(it => !it.stuck);
    return `<section class="va-lost" data-c="${c.id}"><header><h2>Oggetti smarriti <small>${esc(c.className)} · ${items.length} su ${size}</small></h2>
        ${items.length > size - 6 ? '<p class="full">Quasi pieno: gli oggetti nuovi prendono il posto dei più vecchi.</p>' : ''}</header>
      <div class="va-lost-l">${items.map(it => `<button type="button" class="${it.stuck ? '' : 'on'}" data-key="${it.key}" aria-pressed="${!it.stuck}"${it.stuck ? ' disabled' : ''} title="${esc(it.stuck ? `${it.name}: si può ritirare solo in gioco` : it.name)}">
        <img src="${img(it.icon)}" alt="" loading="lazy"><span>${esc(it.name)}${it.quantity > 1 ? ` ×${it.quantity}` : ''}${it.stuck ? '<small>solo in gioco</small>' : it.power ? `<small>◆ ${it.power}</small>` : ''}</span></button>`).join('')}</div>
      ${free.length ? '<p><button type="button" class="btn" data-pull></button></p>' : ''}<div data-out></div></section>`;
  }).join('');
  el.querySelectorAll('.va-lost').forEach(box => {
    const go = box.querySelector('[data-pull]'), out = box.querySelector('[data-out]');
    if (!go) return;
    const chosen = () => [...box.querySelectorAll('.on[data-key]')].map(b => b.dataset.key);
    const label = () => { const n = chosen().length; go.textContent = n === 1 ? 'Ritira 1 oggetto' : `Ritira ${n} oggetti`; go.disabled = !n; };
    label();
    box.querySelectorAll('[data-key]:not(:disabled)').forEach(b => b.onclick = () => {
      b.setAttribute('aria-pressed', String(b.classList.toggle('on')));
      out.innerHTML = ''; // il piano mostrato non vale più
      label();
    });
    go.onclick = () => equipFlow(out, { character: box.dataset.c, pull: chosen() },
      { go: 'Ritira adesso', busy: 'Sto ritirando…', done: 'Oggetti ritirati', same: 'Questi oggetti non sono più tra quelli smarriti.', place: false });
  });
}
