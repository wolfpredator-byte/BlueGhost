// Stagioni ed eventi (#/eventi). Le stagioni e le loro date stanno nel manifest; gli eventi no, e Bungie non pubblica più un calendario:
// dal 9 giugno 2026 (Monumento al trionfo) lo Stendardo di Ferro torna una settimana ogni quattro a partire dal 30 giugno, e le Prove di Osiride
// ci sono da venerdì a martedì nelle altre settimane. Le date passate combaciano con quelle viste dalla community; le prossime sono calcolate.
import { resets } from './today.js';

const DAY = 864e5, WEEK = 7 * DAY, IRON_FROM = Date.UTC(2026, 5, 30, 17), IRON_EVERY = 4 * WEEK;
const iso = (t) => new Date(t).toISOString();

const ironAt = (n) => ({ start: iso(IRON_FROM + n * IRON_EVERY), end: iso(IRON_FROM + n * IRON_EVERY + WEEK) });
const isIron = (tuesday) => ((tuesday - IRON_FROM) % IRON_EVERY + IRON_EVERY) % IRON_EVERY === 0;

// Le Prove di una settimana che comincia quel martedì: dal venerdì al martedì dopo.
const trialsIn = (tuesday) => isIron(tuesday) ? null : { start: iso(tuesday + 3 * DAY), end: iso(tuesday + WEEK) };

export function recurring(now = Date.now()) {
  const week = new Date(resets(now).weekly).getTime() - WEEK, n = Math.floor((now - IRON_FROM) / IRON_EVERY);
  const around = Array.from({ length: 14 }, (_, i) => trialsIn(week + (i - 5) * WEEK)).filter(Boolean);
  const split = (list) => {
    const t = (x) => new Date(x).getTime();
    return { now: list.find(x => t(x.start) <= now && now < t(x.end)) || null, past: list.filter(x => t(x.end) <= now).reverse(), next: list.filter(x => t(x.start) > now) };
  };
  const iron = split(Array.from({ length: n + 4 }, (_, i) => ironAt(i))), trials = split(around);
  return [
    { id: 'ferro', name: 'Stendardo di Ferro', say: 'Una settimana ogni quattro, da un reset all’altro.', times: n + 1, since: iso(IRON_FROM), ...iron },
    { id: 'prove', name: 'Prove di Osiride', say: 'Da venerdì a martedì, tranne nelle settimane dello Stendardo di Ferro.', now: trials.now, past: trials.past.slice(0, 4), next: trials.next.slice(0, 4) },
  ];
}

// Eventi che Bungie ha ritirato con l'ultimo aggiornamento. last: ultimo giorno, solo quando una fonte lo dice.
const RETIRED = { on: '2026-06-09', list: [
  { name: 'Giochi dei Guardiani', last: '2026-04-14' }, { name: 'Solstizio' }, { name: 'Festa delle Anime Perdute' }, { name: 'L’Aurora' },
] };

export function eventsPage(store) {
  const now = Date.now();
  store._seasons ??= store.world.prepare('SELECT json FROM "DestinySeasonDefinition"').all().map(r => JSON.parse(r.json))
    .filter(s => s.displayProperties?.name).sort((a, b) => b.seasonNumber - a.seasonNumber)
    .map(s => ({ hash: String(s.hash >>> 0), number: s.seasonNumber, name: s.displayProperties.name, description: s.displayProperties.description || '',
      icon: /missing_icon/.test(s.displayProperties.icon || 'missing_icon') ? '' : s.displayProperties.icon, image: s.backgroundImagePath || '',
      start: s.startDate || null, end: s.endDate && s.endDate < '2090' ? s.endDate : null, acts: (s.acts || []).map(a => ({ name: a.displayName, start: a.startTime })) }));
  const list = store._seasons, current = list.find(s => s.start && new Date(s.start) <= now && (!s.end || now < new Date(s.end))) || null;
  return { current: current && { ...current, update: current.hash === '2758726560' ? RETIRED.on : null }, seasons: list.filter(s => s !== current), events: recurring(now), retired: RETIRED };
}
