// The activities, grouped the way the game's own menus group them: raids, dungeons, strikes,
// Crucible, Gambit, exploration, story and seasonal modes. One entry per activity name, with its
// art, highest light, place and how many difficulties it has. Built once per manifest.
const ACT = 'DestinyActivityDefinition', MODE = 'DestinyActivityModeDefinition', DEST = 'DestinyDestinationDefinition';
const MISSING = /missing_icon|placeholder|banner_/;
const ok = (p) => (p && !MISSING.test(p) ? p : null);
const baseName = (n) => (n || '').split(':')[0].replace(/\s*\((eroic|leggendari|esperto|maestro|normale|gran maestro)[^)]*\)\s*$/i, '').trim();

const GROUPS = [
  { id: 'incursioni', label: 'Incursioni', tag: 'Squadra di 6', blurb: 'Le sfide più grandi: sei Guardiani, meccaniche da imparare, bottino da leggenda.', modes: ['Incursione'] },
  { id: 'segrete', label: 'Segrete', tag: 'Squadra di 3', blurb: 'Incursioni in miniatura per tre Guardiani, piene di segreti.', modes: ['Segreta'] },
  { id: 'assalti', label: 'Assalti', tag: 'Avanguardia', blurb: 'Le operazioni dell’Avanguardia e Cala la Notte, fino al Gran Maestro.', modes: ['Assalto', 'Cala la Notte a punti', 'Assalti Cala la Notte', 'Cala la Notte autorevole a punti', 'Offensiva vex'] },
  { id: 'crogiolo', label: 'Crogiolo', tag: 'PvP', blurb: 'Guardiano contro Guardiano: Prove di Osiride, Stendardo di Ferro e ogni arena.', modes: ['Crogiolo', 'Rissa', 'Prove di Osiride', 'Frattura', 'Pandemonio', 'Stendardo di Ferro', 'Stendardo di Ferro: Zone di Controllo', 'Prove dei Nove', 'Controllo', 'Scontro', 'Eliminazione'] },
  { id: 'azzardo', label: 'Azzardo', tag: 'PvPvE', blurb: 'Batti i nemici, deposita i frammenti, invadi la squadra avversaria.', modes: ['Azzardo', 'Azzardo Eccelso'] },
  { id: 'esplora', label: 'Esplorazione', tag: 'Mondo aperto', blurb: 'Settori perduti, eventi pubblici e le destinazioni del sistema.', modes: ['Settore perduto', 'Esplora', 'Frontiera senza legge'] },
  { id: 'storia', label: 'Storia', tag: 'Campagne', blurb: 'Le missioni delle campagne, dalla Guerra Rossa alla Forma Ultima.', modes: ['Storia'] },
  { id: 'stagionali', label: 'Stagionali', tag: 'A tempo', blurb: 'Le attività delle stagioni e degli eventi, molte ormai perdute nel tempo.', modes: ['Offensiva', '-', 'Gare di Astori', 'Il Serraglio', 'La Meridiana', 'Sfide dell’Eternità', "Sfide dell'Eternità", 'Verdetto', 'Doppietta', 'Breccia', 'Social'] },
];

export function activityHub(store) {
  if (store._activityHub) return store._activityHub;
  const modes = new Map(store.world.prepare(`SELECT json FROM "${MODE}"`).all().map(r => { const d = JSON.parse(r.json); return [d.hash >>> 0, d]; }));
  const dests = new Map(store.world.prepare(`SELECT json FROM "${DEST}"`).all().map(r => { const d = JSON.parse(r.json); return [d.hash >>> 0, d.displayProperties?.name || '']; }));
  const groupOf = new Map();
  for (const g of GROUPS) for (const m of g.modes) groupOf.set(m, g.id);
  const buckets = new Map(GROUPS.map(g => [g.id, new Map()]));
  const modeIcon = {};

  for (const r of store.world.prepare(`SELECT json FROM "${ACT}"`).all()) {
    const d = JSON.parse(r.json), name = d.displayProperties?.name;
    if (!name || d.redacted || /partita privata|indipendente|competitiva/i.test(name)) continue;
    const art = ok(d.pgcrImage);
    if (!art) continue;
    const mode = modes.get(d.directActivityModeHash >>> 0);
    const gid = groupOf.get(mode?.displayProperties?.name || '-');
    if (!gid) continue;
    if (mode?.displayProperties?.icon && !modeIcon[gid]) modeIcon[gid] = mode.displayProperties.icon;
    const base = baseName(d.originalDisplayProperties?.name || name) || name;
    const key = base.toLowerCase(), b = buckets.get(gid);
    const light = d.activityLightLevel || 0;
    const e = b.get(key);
    if (!e) {
      b.set(key, { hash: String(d.hash >>> 0), name: base, description: d.displayProperties?.description || d.originalDisplayProperties?.description || '',
        art, icon: ok(d.displayProperties?.icon), light, place: dests.get(d.destinationHash >>> 0) || '', variants: 1, pvp: !!d.isPvP });
    } else {
      e.variants++;
      if (light > e.light) e.light = light;
      if (!e.description && d.displayProperties?.description) e.description = d.displayProperties.description;
    }
  }

  const groups = GROUPS.map(g => {
    const list = [...buckets.get(g.id).values()];
    // The ones with most difficulties first: they are the activities people actually play.
    if (g.id === 'incursioni' || g.id === 'segrete') list.sort((a, b) => b.light - a.light || b.variants - a.variants);
    else list.sort((a, b) => b.variants - a.variants || b.light - a.light || a.name.localeCompare(b.name));
    return { id: g.id, label: g.label, tag: g.tag, blurb: g.blurb, icon: modeIcon[g.id] || null, count: list.length, art: list[0]?.art || null, all: list };
  }).filter(g => g.count);
  // The landing gets the first 40 of each mode; a mode page and the search see them all.
  store._activityAll = groups;
  return (store._activityHub = { groups: groups.map(({ all, ...g }) => ({ ...g, activities: all.slice(0, 40) })) });
}

// Story missions by campaign, in release order. The manifest does not say which campaign a mission
// belongs to, so its destination decides; anything else (seasons, exotic missions) goes last.
const CAMPAIGNS = [
  { label: 'La Guerra Rossa', year: 2017, places: ['Zona Morta Europea', "L'Ultima Città", 'Valle Arcadica', 'Echo Mesa', 'Arcologia del Nuovo Pacifico', 'Titano', 'Nessus', 'Io'] },
  { label: 'La Maledizione di Osiride', year: 2017, places: ['Mercurio'] },
  { label: 'La Mente Bellica', year: 2018, places: ['Bacino di Hellas', 'Marte'] },
  { label: 'I Rinnegati', year: 2018, places: ['La Riva Contorta', 'La Città Sognante', 'Prigione degli Anziani'] },
  { label: 'Ombre dal Profondo', year: 2019, places: ['Luna'] },
  { label: 'Oltre la Luce', year: 2020, places: ['Europa', 'Piramide di Europa', 'Zona Eterea Europea', 'Cosmodromo', 'Il Cosmodromo'] },
  { label: 'La Regina dei Sussurri', year: 2022, places: ['Tronomondo di Savathûn'] },
  { label: "L'Eclissi", year: 2023, places: ['Neomuna', 'Orbita di Nettuno'] },
  { label: 'La Forma Ultima', year: 2024, places: ['Pallido Cuore'] },
];
function byCampaign(list) {
  const of = new Map(CAMPAIGNS.flatMap((c, i) => c.places.map(p => [p, i])));
  const out = CAMPAIGNS.map(c => ({ label: c.label, sub: String(c.year), activities: [] }));
  const rest = { label: 'Stagioni e missioni esotiche', sub: 'Altro', activities: [] };
  for (const a of list) (of.has(a.place) ? out[of.get(a.place)] : rest).activities.push(a);
  return [...out, rest].filter(s => s.activities.length);
}

// One mode with every activity in it, for its own page; the story is split by campaign.
export function activityMode(store, id) {
  activityHub(store);
  const g = store._activityAll.find(x => x.id === id);
  if (!g) return null;
  const { all, ...rest } = g;
  return { ...rest, activities: all, ...(id === 'storia' && { sections: byCampaign(all) }) };
}

// Every activity whose name or place contains the text (accents ignored), best matches first.
const fold = (s) => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export function activitySearch(store, text) {
  activityHub(store);
  const q = fold(text).trim();
  if (q.length < 2) return { q: text, total: 0, activities: [] };
  const hits = [];
  for (const g of store._activityAll) for (const a of g.all) {
    const n = fold(a.name), p = fold(a.place);
    const rank = n.startsWith(q) ? 0 : n.includes(' ' + q) ? 1 : n.includes(q) ? 2 : p.includes(q) ? 3 : -1;
    if (rank >= 0) hits.push({ ...a, tag: g.label, rank });
  }
  hits.sort((a, b) => a.rank - b.rank || b.variants - a.variants || a.name.localeCompare(b.name));
  return { q: text, total: hits.length, activities: hits.slice(0, 60).map(({ rank, ...a }) => a) };
}

// This week's activities for the top of the list: the Nightfall and the player's featured activities
// (when signed in, from their character), then the raids with a weekly challenge (public rotation).
// pub is publicToday(), mine is personalToday() or null.
export function activityWeek(store, pub, mine) {
  const dests = (h) => store.getDef(DEST, h)?.displayProperties?.name || '';
  const out = [], seen = new Set();
  const add = (hash, tag, { full = false, art = null, done } = {}) => {
    const d = store.getDef(ACT, hash);
    if (!d?.displayProperties?.name) return;
    const name = full ? (d.displayProperties.name.split(':')[1] || d.displayProperties.name).trim() : baseName(d.originalDisplayProperties?.name || d.displayProperties.name);
    const key = name.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ hash: String(hash >>> 0), name, description: d.displayProperties.description || '', art: ok(d.pgcrImage) || ok(art),
      light: d.activityLightLevel || 0, place: dests(d.destinationHash), variants: 1, tag, ...(done != null && { done }) });
  };
  const acts = mine?.activities || [];
  // The weekly Nightfall strike is the activity named "Cala la Notte: <strike>: <difficulty>"; it shows as the strike's name.
  const nf = acts.find(a => a.type === 'Cala la Notte' && /^cala la notte:/i.test(store.getDef(ACT, a.activity)?.displayProperties?.name || ''));
  if (nf) add(nf.activity, 'Cala la Notte della settimana', { full: true, done: nf.done });
  for (const r of pub?.raids || []) if (r.featured) add(r.activity, 'Incursione in evidenza', { art: r.image });
  for (const a of acts) if (a.focused) add(a.activity, 'In evidenza per te', { done: a.done });
  return { reset: pub?.resets?.weekly || null, signedIn: !!mine, activities: out.filter(a => a.art).slice(0, 12) };
}
