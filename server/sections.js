// Sezioni del sito: come il gioco raggruppa le cose, non come le tabelle del manifest.
// I test usano solo valori indipendenti dalla lingua (tipi, categorie, identificatori dei plug).

const ITEM = 'DestinyInventoryItemDefinition';
const ACTIVITY = 'DestinyActivityDefinition';

// Test sulle definizioni, applicati una volta sola durante la costruzione del catalogo.
const pc = (d) => d.plug?.plugCategoryIdentifier || '';
const isMod = (d) => d.itemType === 19;
const ornament = (d) => isMod(d) && !/empty/.test(pc(d)) && /_skins$|^armor_skins_|_glow$|kill_vfx/.test(pc(d));
const shader = (d) => isMod(d) && pc(d) === 'shader';
const emote = (d) => d.itemType === 23 || (isMod(d) && /^emote/.test(pc(d)));
const vehicle = (d) => [21, 22].includes(d.itemType) || (isMod(d) && pc(d) === 'ship.spawnfx');
const ghost = (d) => d.itemType === 24 || (isMod(d) && pc(d) === 'hologram');
const hasCat = (d, c) => (d.itemCategoryHashes || []).includes(c);
// Abilità delle sottoclassi: "classe.elemento.tipo" (es. hunter.arc.aspects, shared.void.fragments).
// Gli alloggiamenti vuoti hanno lo stesso identificatore ma nessun tipo visualizzato.
const ability = (...kinds) => (d) => isMod(d) && !!d.itemTypeDisplayName
  && new RegExp(`^(hunter|titan|warlock|shared)\\.[a-z]+\\.(${kinds.join('|')})$`).test(pc(d));

export const SECTIONS = {
  armi: {
    label: 'Armi', tbl: ITEM, dedupe: true, filters: ['typeName', 'tier', 'dmg'], sort: 'tier',
    tabs: [
      { id: 'armi', label: 'Armi', test: (d) => d.itemType === 3 },
      { id: 'schemi', label: 'Schemi', test: (d) => d.itemType === 30 },
    ],
  },
  armature: {
    label: 'Armature', tbl: ITEM, dedupe: true, filters: ['typeName', 'tier', 'cls'], sort: 'tier',
    tabs: [{ id: 'armature', label: 'Armature', test: (d) => d.itemType === 2 }],
  },
  estetica: {
    label: 'Estetica', tbl: ITEM, dedupe: true, filters: ['typeName', 'tier', 'cls'], sort: 'tier',
    tabs: [
      { id: 'tutto', label: 'Tutto', all: true },
      { id: 'ornamenti', label: 'Decori', test: ornament },
      { id: 'shader', label: 'Shader', test: shader },
      { id: 'emote', label: 'Emote', test: emote },
      { id: 'navi', label: 'Navi e astori', test: vehicle },
      { id: 'spettri', label: 'Spettri', test: ghost },
      { id: 'emblemi', label: 'Emblemi', test: (d) => d.itemType === 14 },
      { id: 'finali', label: 'Mosse finali', test: (d) => d.itemType === 29 },
    ],
  },
  sottoclassi: {
    label: 'Sottoclassi', tbl: ITEM, dedupe: true, filters: ['typeName', 'cls'], sort: 'type',
    tabs: [
      { id: 'sottoclassi', label: 'Sottoclassi', test: (d) => d.itemType === 16 },
      { id: 'super', label: 'Super', test: ability('supers') },
      { id: 'aspetti', label: 'Aspetti', test: ability('aspects', 'totems') },
      { id: 'frammenti', label: 'Frammenti', test: ability('fragments', 'trinkets') },
      { id: 'granate', label: 'Granate', test: ability('grenades', 'prism_grenade') },
      { id: 'corpo', label: 'Corpo a corpo', test: ability('melee') },
      { id: 'classe', label: 'Abilità di classe', test: ability('class_abilities') },
      { id: 'movimento', label: 'Movimento', test: ability('movement') },
    ],
  },
  valute: {
    label: 'Valute e materiali', tbl: ITEM, dedupe: true, filters: ['typeName'], sort: 'name',
    tabs: [
      { id: 'valute', label: 'Valute', test: (d) => d.itemType === 1 },
      { id: 'materiali', label: 'Materiali', test: (d) => ![1, 20].includes(d.itemType) && hasCat(d, 40) },
    ],
  },
  attivita: {
    label: 'Attività', tbl: ACTIVITY, dedupe: true, filters: ['typeName'], sort: 'type', wide: true,
    tabs: [{ id: 'tutte', label: 'Tutte', test: () => true }],
  },
  altro: {
    label: 'Altro', tbl: ITEM, dedupe: true, filters: ['typeName', 'tier'], sort: 'name',
    tabs: [
      { id: 'missioni', label: 'Missioni', test: (d) => d.itemType === 15 },
      { id: 'taglie', label: 'Taglie', test: (d) => d.itemType === 26 },
      { id: 'consumabili', label: 'Consumabili', test: (d) => d.itemType === 9 },
      { id: 'artefatti', label: 'Artefatti stagionali', test: (d) => d.itemType === 28 },
    ],
  },
};

// Sezione e scheda di una definizione: [sezione, scheda] oppure null.
export function classify(tbl, def) {
  for (const [id, sec] of Object.entries(SECTIONS)) {
    if (sec.tbl !== tbl) continue;
    for (const tab of sec.tabs) if (tab.test?.(def)) return [id, tab.id];
  }
  return null;
}
export const sectionForItem = (def) => classify(ITEM, def);

// Pagine ad albero (nodi di presentazione), con le radici prese da /Platform/Settings.
export const TREES = {
  trionfi: {
    label: 'Trionfi',
    tabs: [
      { id: 'trionfi', label: 'Trionfi', root: 'activeTriumphsRootNodeHash' },
      { id: 'titoli', label: 'Titoli', root: 'activeSealsRootNodeHash' },
      // Come in gioco: gli storici non hanno una scheda, stanno sotto quelli attivi.
      { id: 'storici', label: 'Trionfi storici', root: 'legacyTriumphsRootNodeHash', under: 'trionfi' },
      { id: 'titoli-storici', label: 'Titoli storici', root: 'legacySealsRootNodeHash', under: 'titoli' },
    ],
  },
  collezioni: {
    label: 'Collezioni',
    tabs: [
      { id: 'oggetti', label: 'Oggetti', root: 'collectionRootNode' },
      { id: 'distintivi', label: 'Distintivi', root: 'badgesRootNode' },
      { id: 'catalizzatori', label: 'Modelli e catalizzatori', root: 'exoticCatalystsRootNodeHash' },
      { id: 'medaglie', label: 'Medaglie', root: 'medalsRootNodeHash' },
    ],
  },
  lore: {
    label: 'Lore',
    tabs: [{ id: 'libri', label: 'Libri', root: 'loreRootNodeHash' }],
  },
};
