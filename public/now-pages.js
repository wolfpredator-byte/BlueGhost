// "Adesso": Rotazioni (#/rotazioni), Eventi e stagioni (#/eventi). Aperte a tutti, senza accesso. I venditori stanno in shops.js.
const date = (iso, year) => new Date(iso).toLocaleDateString('it-IT', { day: 'numeric', month: 'long', ...(year ? { year: 'numeric' } : {}) });
const span = (x) => new Date(x.start).getMonth() === new Date(x.end).getMonth() ? `${new Date(x.start).getDate()} – ${date(x.end, true)}` : `${date(x.start)} – ${date(x.end, true)}`;

// Ricompense: armi ed esotici con il nome, il resto in icone.
const itemLink = (d, i) => d.defLink(d.ITEM_TBL, i.id || i.hash);
const loot = (d, list) => {
  if (!list?.length) return '<p class="muted">Bungie non indica ricompense precise per questa attività.</p>';
  const named = list.filter(i => i.itemType === 3 || (i.tier || i.tierType) === 6), rest = list.filter(i => !named.includes(i));
  return `${named.length ? `<div class="nw-named">${named.map(i => `<a href="${itemLink(d, i)}"><img src="${d.img(i.icon)}" alt="" loading="lazy"><span>${d.esc(i.name)}</span></a>`).join('')}</div>` : ''}
    ${rest.length ? `<div class="nw-icons">${rest.map(i => `<a href="${itemLink(d, i)}" title="${d.esc(i.name)}"><img src="${d.img(i.icon)}" alt="${d.esc(i.name)}" loading="lazy"></a>`).join('')}</div>` : ''}`;
};
const activity = (d, a, tag, rewards) => `<article class="nw-act"><a class="nw-pic" href="${d.defLink('DestinyActivityDefinition', a.activity)}">${a.image ? `<img src="${d.img(a.image)}" alt="" loading="lazy">` : ''}<b>${d.esc(a.name)}</b>${tag ? `<span>${d.esc(tag)}</span>` : ''}</a><div>${loot(d, rewards)}</div></article>`;
const block = (title, note, body) => `<section class="nw-block"><h2>${title}</h2>${note ? `<p class="muted">${note}</p>` : ''}${body}</section>`;

export async function viewRotations(d) {
  const { $app, api, esc, until, whenIt, defLink } = d;
  const r = await api('rotazioni');
  if (d.stale()) return;
  const [now, ...next] = r.rotation || [], done = new Set([...r.raids, ...(now?.dungeons || [])].map(a => a.name));
  const offer = r.offer.filter(a => !done.has(a.name) && a.type !== 'Storia'), pvp = offer.filter(a => a.pvp), pve = offer.filter(a => !a.pvp);
  const types = [...new Set(pve.map(a => a.type))].sort((a, b) => (b === 'Cala la Notte') - (a === 'Cala la Notte') || a.localeCompare(b, 'it'));
  const names = (l) => l.map(a => { const ex = (r.loot[a.name] || []).find(i => i.tier === 6 && i.itemType === 3);
    return `<span class="nw-next"><a href="${defLink('DestinyActivityDefinition', a.activity)}">${esc(a.name)}</a>${ex ? `<a class="nw-ex" href="${itemLink(d, ex)}"><img src="${d.img(ex.icon)}" alt="" loading="lazy">${esc(ex.name)}</a>` : ''}</span>`; }).join('');
  $app.innerHTML = `<h1 class="page-title">Rotazioni</h1>
    ${r.resets ? `<p class="muted">Reset giornaliero tra <b>${until(r.resets.daily)}</b>. Reset settimanale tra <b>${until(r.resets.weekly)}</b>, ${whenIt(r.resets.weekly)}.</p>` : ''}
    ${r.demo ? '<p class="muted">Profilo di prova: Crogiolo e altre attività non sono quelle di oggi.</p>' : ''}
    ${r.raids.some(a => a.featured) ? block('Incursioni della settimana', '', r.raids.filter(a => a.featured).map(a => activity(d, a, '', r.loot[a.name])).join('')) : ''}
    ${now ? block('Segrete della settimana', 'Previste dall’ordine osservato dalla community.', now.dungeons.map(a => activity(d, a, '', r.loot[a.name])).join('')) : ''}
    ${types.map(t => block(esc(t), '', pve.filter(a => a.type === t).map(a => activity(d, a, a.focused ? 'In evidenza' : '', a.rewards)).join(''))).join('')}
    ${pvp.length ? block('Crogiolo', '', pvp.map(a => activity(d, a, a.focused ? 'In evidenza' : '', a.rewards)).join('')) : ''}
    ${offer.length ? '' : block('Crogiolo, Cala la Notte e altre attività', 'In questo momento il sito non riesce a leggerle dal gioco.', '')}
    ${next.length ? block('Prossime settimane', 'Previsione dall’ordine osservato dalla community, con l’arma esotica di ogni attività. Bungie può cambiarlo.',
      `<div class="nw-weeks">${next.map(w => `<div><b>${date(w.start)}</b><p><small>Incursioni</small>${names(w.raids)}</p><p><small>Segrete</small>${names(w.dungeons)}</p></div>`).join('')}</div>`) : ''}`;
}

const eventCard = (d, e) => `<article class="nw-event${e.now ? ' on' : ''}"><h3>${d.esc(e.name)}</h3><p>${d.esc(e.say)}</p>
    <div class="nw-when">${e.now ? `<small>In corso, finisce tra</small><strong>${d.until(e.now.end)}</strong>` : e.next[0] ? `<small>Dovrebbe tornare tra</small><strong>${d.until(e.next[0].start)}</strong>` : ''}</div>
    ${e.times ? `<p>Dal ${date(e.since, true)} c’è stato <b>${e.times} ${e.times === 1 ? 'volta' : 'volte'}</b>.</p>` : ''}
    <div class="nw-dates"><div><small>${e.times ? 'Tutte le volte passate' : 'Ultime volte'}</small>${e.past.map(x => `<span>${span(x)}</span>`).join('')}</div><div><small>Prossime, previste</small>${e.next.map(x => `<span>${span(x)}</span>`).join('')}</div></div></article>`;

export async function viewEvents(d) {
  const { $app, api, esc, img } = d;
  const r = await api('eventi'), c = r.current, gone = r.retired;
  if (d.stale()) return;
  $app.innerHTML = `<h1 class="page-title">Eventi e stagioni</h1>
    ${c ? `<section class="nw-season"${c.image ? ` style="--pic:url('${img(c.image)}')"` : ''}><small>Stagione in corso</small><h2>${esc(c.name)}</h2><p>${esc(c.description)}</p><p>Iniziata il ${date(c.start, true)}${c.update ? `, con l’ultimo grande aggiornamento il ${date(c.update, true)}` : ''}. ${c.end ? `Finisce il ${date(c.end, true)}.` : 'Bungie non ha fissato una fine.'}</p></section>` : ''}
    ${block('Eventi che tornano', 'Bungie non pubblica un calendario: le date sono calcolate dalla cadenza seguita dal 30 giugno 2026 e possono cambiare.', `<div class="nw-events">${r.events.map(e => eventCard(d, e)).join('')}</div>`)}
    ${block('Eventi ritirati', `Bungie li ha tolti il ${date(gone.on, true)}. Per ora non è previsto un ritorno.`, `<ul class="nw-gone">${gone.list.map(e => `<li><b>${esc(e.name)}</b><span>${e.last ? `Ultima volta fino al ${date(e.last, true)}` : 'Ultima data non disponibile'}</span></li>`).join('')}</ul>`)}
    ${block('Stagioni passate', '', `<ol class="nw-seasons">${r.seasons.map(s => `<li>${s.icon ? `<img src="${img(s.icon)}" alt="" loading="lazy">` : '<i></i>'}<span><b>${esc(s.name)}</b><small>Stagione ${s.number}${s.start && s.end ? `, ${date(s.start, true)} – ${date(s.end, true)}` : ''}</small></span></li>`).join('')}</ol>`)}`;
}
