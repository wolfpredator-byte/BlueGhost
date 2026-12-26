// Cosa ti aspetta in un'attività precisa, per la creazione guidata delle build: scudi e campioni che Bungie dichiara per ogni
// difficoltà, più qualche nota sugli incontri presa dalle guide della community, con la fonte. Il manifest non dice quali nemici ci sono,
// né chi sono i boss, né quale picco elementale è attivo: chi usa questi dati lo deve dire.
const ACT = 'DestinyActivityDefinition';
// Tipi di attività in cui una build pensata apposta ha senso, nell'ordine in cui si mostrano.
const TYPES = [['Segrete', /^segreta/i], ['Incursioni', /^incursione/i]];
// Raccolte di boss e incursioni che non sono più nel gioco: nel manifest restano, ma nessuno può giocarle.
const SKIP = /^(bis|riproposta) in evidenza|^pantheon|^leviatano|^corona del tormento|^sciagura del passato/i, SKIP_LEVEL = /matchmaking|personalizzata|privata|livello \d|guidat/i;
const ELEMENTS = [['arco', /\[Arco\]/], ['solare', /\[Solare\]/], ['vuoto', /\[Vuoto\]/], ['stasi', /\[Stasi\]/], ['telascura', /\[Telascura\]/]];
const CHAMPIONS = [[1, /\[Perforante\]|campioni barriera/i], [2, /\[Disturbo\]|campioni sovraccarichi/i], [3, /\[Stordimento\]|campioni inarrestabili/i]];

// Incontri raccontati dalle guide, per nome dell'attività. Solo fatti letti nelle fonti indicate.
const NOTES = {
  'Dottrina dilaniata': {
    lines: ['Tre incontri. Nel secondo il boss è un costrutto accompagnato da Stridenti.', 'Il boss finale, Kerrev, si danneggia solo dopo che il suo scudo è caduto: servono tanti danni in poco tempo.', 'Per lui le guide consigliano lanciarazzi, fucili a fusione lineare con Divinità, oppure spade.'],
    sources: [['The Game Post', 'https://thegamepost.com/destiny-2-sundered-doctrine-dungeon-guide/'], ['Dot Esports', 'https://dotesports.com/destiny/guides/how-to-defeat-kerrev-the-erased-and-beat-the-third-encounter-in-sundered-doctrine-in-destiny-2']],
  },
};

const typeName = (store, h) => store.getDef('DestinyActivityTypeDefinition', h)?.displayProperties?.name || '';
const mods = (store, d) => { const out = new Map();
  for (const m of d.modifiers || []) { const p = store.getDef('DestinyActivityModifierDefinition', m.activityModifierHash)?.displayProperties; if (p?.name) out.set(p.name, (p.description || '').replace(/\s*[({]var:\d+[)}]/g, '').replace(/\s*:\s*$/, '.').trim()); }
  return [...out]; };

const CONTEST = /contesa|competizione/i;
// Della stessa difficoltà il manifest tiene anche copie vecchie, che dichiarano meno: vale quella che dice di più su scudi e campioni.
const readLevel = (store, label, defs) => defs.map(d => readCopy(store, label, d))
  .sort((a, b) => a.contest - b.contest || b.shields.length + b.champions.length - a.shields.length - a.champions.length || b.size - a.size)[0];
function readCopy(store, label, d) {
  const shields = new Set(), champions = new Set(), rules = [];
  for (const [name, text] of mods(store, d)) {
    if (/scud/i.test(name + text) && !/picco/i.test(name)) for (const [e, re] of ELEMENTS) if (re.test(text)) shields.add(e);
    if (/campion/i.test(name + text)) for (const [c, re] of CHAMPIONS) if (re.test(text)) champions.add(c);
    if (/gioco di combinazioni|equipaggiamento bloccato/i.test(name) || CONTEST.test(name)) rules.push({ name, text });
  }
  return { hash: String(d.hash >>> 0), label, shields: [...shields], champions: [...champions].sort(), rules, size: d.modifiers?.length || 0, contest: rules.some(r => CONTEST.test(r.name)) };
}

// Tutte le attività scelte, costruite una volta: { hash dell'attività: { hash, name, type, image, levels, notes } }.
function briefs(store) {
  if (store._briefs) return store._briefs;
  const all = new Map();
  for (const r of store.world.prepare(`SELECT json FROM "${ACT}"`).all()) {
    const d = JSON.parse(r.json), name = d.displayProperties?.name;
    if (!name || d.redacted || d.isPvP || SKIP.test(name)) continue;
    const type = TYPES.find(([, re]) => re.test(typeName(store, d.activityTypeHash)))?.[0];
    if (!type) continue;
    const bits = name.split(':').map(x => x.trim()), named = bits.shift(), label = (bits.join(': ') || 'Normale').replace(/^standard$/i, 'Normale'); // due nomi per la stessa difficoltà
    const key = `${type}|${named}`, a = all.get(key) || { type, name: named, image: '', levels: new Map() };
    all.set(key, a);
    a.image ||= d.pgcrImage || '';
    if (!SKIP_LEVEL.test(label)) a.levels.set(label, [...(a.levels.get(label) || []), d]);
  }
  const RANK = ['normale', 'esperto', 'leggenda', 'leggendaria', 'maestro', 'gran maestro', 'contesa'], rank = (l) => (RANK.indexOf(l.toLowerCase()) + 1) || 50;
  const out = new Map();
  for (const a of all.values()) {
    const levels = [...a.levels].map(([label, defs]) => readLevel(store, label, defs)).sort((x, y) => rank(x.label) - rank(y.label));
    if (levels.length) out.set(levels[0].hash, { hash: levels[0].hash, name: a.name, type: a.type, image: a.image, levels, notes: NOTES[a.name] || null });
  }
  return (store._briefs = out);
}

/** Le attività tra cui scegliere: [{ type, list: [{ hash, name, image }] }], una voce per nome. */
export const briefList = (store) => TYPES.map(([type]) => ({ type, list: [...briefs(store).values()].filter(a => a.type === type)
  .map(({ hash, name, image }) => ({ hash, name, image })).sort((a, b) => a.name.localeCompare(b.name, 'it')) })).filter(g => g.list.length);

/** Un'attività, cercata con l'hash di una qualsiasi delle sue difficoltà. */
export const activityBrief = (store, hash) => [...briefs(store).values()].find(a => a.levels.some(l => l.hash === String(hash))) || null;
