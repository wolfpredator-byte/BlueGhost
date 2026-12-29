// La home (#/): reset settimanale, notizie di Bungie, cos'è il sito e l'invito ad accedere.
// È uguale per tutti, con o senza accesso. Rotazioni, eventi e venditori hanno le loro pagine, nel menu sotto Adesso.
const clock = (iso) => `<strong class="hf-clock" data-clock="${iso}"></strong>`;
const day = (iso) => new Date(iso).toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' });

const news = ({ news: list, esc, ARROW }) => {
  if (!list?.length) return '';
  const [first, ...rest] = list, open = (n, cls) => `<a${cls} href="${esc(n.link)}" target="_blank" rel="noopener noreferrer">`;
  const words = (n) => `<span><time datetime="${esc(n.date)}">${day(n.date)}</time><b>${esc(n.title)}</b>${n.text ? `<small>${esc(n.text)}</small>` : ''}</span>`;
  return `<section class="hf-news hi-pad" aria-label="Notizie"><div class="hi-head"><h2 class="big">Notizie da Bungie</h2><a class="hf-all" href="https://www.bungie.net/7/it/News" target="_blank" rel="noopener noreferrer">Tutte su Bungie.net ${ARROW}</a></div>
    <div class="hf-press">${open(first, ' class="first"')}${first.image ? `<img src="${esc(first.image)}" alt="" loading="lazy">` : ''}${words(first)}</a>
      <div>${rest.map(n => `${open(n, '')}${words(n)}</a>`).join('')}</div></div></section>`;
};

const DOES = [
  ['#/rotazioni', 'Cosa c’è questa settimana', 'Incursioni, segrete e attività, con le ricompense e le settimane dopo.'],
  ['#/eventi', 'Quando torna un evento', 'La stagione in corso, le date passate e quelle previste.'],
  ['#/venditori', 'Chi vende cosa', 'Gli oggetti in vendita e il venditore con l’offerta migliore.'],
  ['#/s/armi', 'Ogni oggetto del gioco', 'Armi, armature ed estetica, con statistiche e perk.'],
  ['#/b', 'Prova una build', 'La componi nel Builder e la condividi con un link.'],
  ['#/mappe', 'Trova quello che cerchi', 'Mappe con zone, collezionabili e venditori.'],
];
const about = ({ fmt, status }) => `<section class="hf-join hf-about hi-pad"><div><h2 class="big">Cos’è BlueGhost</h2>
      <p>Un sito in italiano su Destiny 2. Mette insieme i dati del gioco e ti dice cosa fare, cosa cercare e cosa vale la pena tenere.</p>
      <p>Per usarlo non serve l’accesso.</p>
      <small>${fmt(status.total)} definizioni dal gioco, aggiornate il ${day(status.builtAt)}.</small></div>
    <ul>${DOES.map(([to, b, s]) => `<li><a href="${to}"><b>${b}</b><span>${s}</span></a></li>`).join('')}</ul></section>`;

const WHY = [
  ['Il tuo Guardiano', 'Personaggi, statistiche, taglie e missioni in corso.'],
  ['Build con quello che hai', 'Il Builder parte dalle tue armi e armature, con i loro perk reali.'],
  ['Dotazioni', 'Salvi le build sul tuo account e le equipaggi da qui.'],
  ['Deposito in ordine', 'Un voto a ogni arma e una proposta di cosa scartare.'],
  ['Companion', 'Mentre giochi, ti dice se il pezzo appena ottenuto vale la pena.'],
  ['Quanto ti manca', 'I tuoi progressi su trionfi, titoli e collezioni.'],
];
const join = ({ logged, ARROW }) => `<section class="hf-join hi-pad"><div><h2 class="big">${logged ? 'Hai già fatto l’accesso' : 'Fai l’accesso'}</h2>
      <p>${logged ? 'Tutto questo ti aspetta nella pagina del tuo Guardiano.' : 'Con il tuo account Bungie, BlueGhost lavora su quello che possiedi davvero.'}</p>
      <a class="hi-go" href="#/me">${logged ? 'Apri il mio Guardiano' : 'Accedi con Bungie'} ${ARROW}</a>
      <small>BlueGhost sposta o equipaggia oggetti solo quando lo chiedi tu, e non smonta mai niente.</small></div>
    <ul>${WHY.map(([b, s]) => `<li><b>${b}</b><span>${s}</span></li>`).join('')}</ul></section>`;

export function fusione(d) {
  const { t, whenIt } = d;
  return `<section class="hf-now" aria-label="Reset settimanale">${t.resets ? `<div class="hf-next"><span>Il reset settimanale è tra</span>${clock(t.resets.weekly)}<span>${whenIt(t.resets.weekly)}</span></div>` : ''}</section>
    ${about(d)}${news(d)}${join(d)}`;
}

const two = (n) => String(Math.floor(n)).padStart(2, '0');

export function wireFusion(root) {
  const hero = root.querySelector('.h-hero');

  // Contatori dal vivo.
  const tick = () => {
    if (!root.isConnected) return stop();
    root.querySelectorAll('[data-clock]').forEach(c => {
      const s = Math.max(0, Math.floor((new Date(c.dataset.clock) - Date.now()) / 1000)), g = Math.floor(s / 86400);
      c.textContent = `${g ? `${g}g ` : ''}${two(s / 3600 % 24)}:${two(s / 60 % 60)}:${two(s % 60)}`;
    });
  };
  // La luce dell'hero continua sul conto alla rovescia: le serve l'altezza dell'hero.
  const layout = () => { if (!root.isConnected) return stop(); root.style.setProperty('--hh', `${hero.getBoundingClientRect().height}px`); };
  const timer = setInterval(tick, 1000);
  const stop = () => { clearInterval(timer); removeEventListener('resize', layout); };
  addEventListener('resize', layout);
  tick(); layout();
}
