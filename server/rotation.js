// Rotazione settimanale di incursioni e segrete.
// Bungie dice solo quali incursioni hanno la sfida adesso; l'ordine è quello osservato dalla community (d2rad.com, dicembre 2026).
// Le incursioni si riagganciano da sole: si parte da quelle che Bungie dà per questa settimana. Se non combaciano con l'ordine, niente previsione.
const ACT = 'DestinyActivityDefinition', WEEK = 7 * 864e5;

// Pietre miliari, due alla settimana. Deserto perpetuo è sempre in evidenza e resta fuori dal giro.
const RAIDS = ['292102995', '2712317338', '3699252268', '541780856', '540415767', '1888320892', '4196566271', '2136320298', '3181387331'];
// Le segrete hanno due giri separati, uno da quattro e uno da sei. Senza accesso Bungie non le dice: si contano le settimane dal 22/12/2026.
const DUNGEONS = [
  [4148187374, 4078656646, 2032534090, 2582501063],                         // Profezia, Morsa della cupidigia, Il trono infranto, Fossa dell'Eresia
  [300092127, 3834447244, 2823159265, 1262462921, 313828469, 2004855007],   // Comando del Vespro, Dottrina dilaniata, Dualità, Pinnacolo dell'Osservatrice, Spettri del Profondo, Rovina della Signora della Guerra
];
const DUNGEONS_FROM = Date.UTC(2026, 11, 22, 17);

// Una voce per settimana, la prima è quella in corso: [{ start, raids, dungeons }]. raids sono le voci di publicToday().
export function rotation(store, raids, weeklyReset, weeks = 8) {
  const start = new Date(weeklyReset).getTime() - WEEK, n = RAIDS.length;
  const by = new Map(raids.map(r => [r.milestone, r])), on = raids.filter(r => r.featured && RAIDS.includes(r.milestone)).map(r => r.milestone);
  const at = on.length === 2 ? RAIDS.findIndex((h, i) => on.includes(h) && on.includes(RAIDS[(i + 1) % n])) : -1;
  if (at < 0) return [];
  const turn = Math.round((start - DUNGEONS_FROM) / WEEK), mod = (a, b) => ((a % b) + b) % b;
  const dungeon = (hash) => {
    const d = store.getDef(ACT, hash), name = (d?.originalDisplayProperties?.name || d?.displayProperties?.name || '').split(':')[0].trim();
    return name ? { activity: String(hash), name, image: d.pgcrImage || '' } : null;
  };
  return Array.from({ length: weeks }, (_, w) => ({
    start: new Date(start + w * WEEK).toISOString(),
    raids: [0, 1].map(k => by.get(RAIDS[(at + w * 2 + k) % n])).filter(Boolean).map(r => ({ activity: r.activity, name: r.name, image: r.image })),
    dungeons: DUNGEONS.map(l => dungeon(l[mod(turn + w, l.length)])).filter(Boolean),
  }));
}
