// Categorie della lore: people, factions and places, each gathering every entry that names them
// (like the Ishtar Collective's automated categories). The ledes are our own words.
import { chaptersOf } from './lore.js';
import { loreArchive } from './lore-archive.js';

export const CATEGORIES = [
  // Personaggi
  { id: 'cayde-6', name: 'Cayde-6', group: 'Personaggi', terms: ['Cayde'], d: 'Exo, Cacciatore e Avanguardia dei Cacciatori: il più ironico dei Guardiani, fino all’ultima mano.' },
  { id: 'zavala', name: 'Comandante Zavala', group: 'Personaggi', terms: ['Zavala'], d: 'Il Titano che guida l’Avanguardia e porta sulle spalle la difesa dell’Ultima Città.' },
  { id: 'ikora-rey', name: 'Ikora Rey', group: 'Personaggi', terms: ['Ikora'], d: 'Avanguardia degli Stregoni, studiosa e guida degli Occulti.' },
  { id: 'eris-morn', name: 'Eris Morn', group: 'Personaggi', terms: ['Eris'], d: 'Sopravvissuta alla Fossa dell’Alveare, ha dedicato la vita a capire l’Oscurità.' },
  { id: 'osiride', name: 'Osiride', group: 'Personaggi', terms: ['Osiride'], d: 'Il più grande stregone della Città, esiliato per le sue ricerche sui Vex e sull’Oscurità.' },
  { id: 'saint-14', name: 'Saint-14', group: 'Personaggi', terms: ['Saint-14'], d: 'Titano leggendario, eroe della Breccia del Crepuscolo e compagno di Osiride.' },
  { id: 'shaxx', name: 'Lord Shaxx', group: 'Personaggi', terms: ['Shaxx'], d: 'Maestro del Crogiolo, un tempo comandante sulle mura della Città.' },
  { id: 'saladin', name: 'Lord Saladin', group: 'Personaggi', terms: ['Saladin'], d: 'L’ultimo dei Signori del Ferro, custode dello Stendardo di Ferro.' },
  { id: 'mara-sov', name: 'Mara Sov', group: 'Personaggi', terms: ['Mara'], d: 'Regina degli Insonni, stratega che gioca su secoli e mondi.' },
  { id: 'uldren-sov', name: 'Uldren Sov', group: 'Personaggi', terms: ['Uldren'], d: 'Il principe degli Insonni, l’uomo che uccise Cayde-6.' },
  { id: 'crow', name: 'Corvo', group: 'Personaggi', terms: ['Corvo'], d: 'Guardiano risorto senza memoria del suo passato da principe.' },
  { id: 'ramingo', name: 'Il Ramingo', group: 'Personaggi', terms: ['Ramingo'], d: 'Il Guardiano che gioca d’azzardo con la Luce e con l’Oscurità.' },
  { id: 'ana-bray', name: 'Ana Bray', group: 'Personaggi', terms: ['Ana Bray', 'Ana '], d: 'Erede della famiglia Bray e voce di Rasputin.' },
  { id: 'clovis-bray', name: 'Clovis Bray', group: 'Personaggi', terms: ['Clovis'], d: 'Scienziato e fondatore di un impero costruito sugli studi del Viaggiatore.' },
  { id: 'rasputin', name: 'Rasputin', group: 'Personaggi', terms: ['Rasputin'], d: 'La Mente Bellica che vegliava sulla Terra.' },
  { id: 'oryx', name: 'Oryx', group: 'Personaggi', terms: ['Oryx'], d: 'Il Re Corrotto dell’Alveare, che un tempo fu Aurash.' },
  { id: 'savathun', name: 'Savathûn', group: 'Personaggi', terms: ['Savathûn'], d: 'La Regina della Stregoneria, la sorella degli inganni.' },
  { id: 'xivu-arath', name: 'Xivu Arath', group: 'Personaggi', terms: ['Xivu Arath'], d: 'La dea della guerra dell’Alveare.' },
  { id: 'calus', name: 'Calus', group: 'Personaggi', terms: ['Calus'], d: 'L’imperatore Cabal in esilio, poi discepolo del Testimone.' },
  { id: 'caiatl', name: 'Caiatl', group: 'Personaggi', terms: ['Caiatl'], d: 'Figlia di Calus e imperatrice dei Cabal.' },
  { id: 'mithrax', name: 'Mithrax', group: 'Personaggi', terms: ['Mithrax'], d: 'Kell della Casata della Luce, alleato degli Eliksni nella Città.' },
  { id: 'eramis', name: 'Eramis', group: 'Personaggi', terms: ['Eramis'], d: 'Kell della Casata della Salvezza, che abbracciò l’Oscurità su Europa.' },
  { id: 'riven', name: 'Riven', group: 'Personaggi', terms: ['Riven'], d: 'L’ultima Ahamkara, che esaudisce desideri a un prezzo.' },
  { id: 'elsie-bray', name: 'Elsie Bray', group: 'Personaggi', terms: ['Elsie'], d: 'L’Exo Sconosciuta, viaggiatrice nel tempo e sorella di Ana.' },
  { id: 'testimone', name: 'Il Testimone', group: 'Personaggi', terms: ['Testimone'], d: 'L’entità che insegue il Viaggiatore attraverso le galassie.' },
  // Fazioni e popoli
  { id: 'avanguardia', name: 'Avanguardia', group: 'Fazioni', terms: ['Avanguardia'], d: 'I comandanti dei Guardiani dell’Ultima Città.' },
  { id: 'signori-del-ferro', name: 'Signori del Ferro', group: 'Fazioni', terms: ['Signori del Ferro', 'Signore del Ferro'], d: 'I primi Risorti a giurare di proteggere gli innocenti.' },
  { id: 'insonni', name: 'Insonni', group: 'Fazioni', terms: ['Insonni', 'insonni'], d: 'Il popolo nato tra Luce e Oscurità, dall’equipaggio dell’Esodo Nero.' },
  { id: 'alveare', name: 'Alveare', group: 'Fazioni', terms: ['Alveare', 'alveare'], d: 'Le progenie di Oryx, Savathûn e Xivu Arath, nate dal patto coi vermi.' },
  { id: 'vex', name: 'Vex', group: 'Fazioni', terms: ['Vex', 'vex'], d: 'Macchine che calcolano ogni futuro per diventare l’unica cosa che esiste.' },
  { id: 'cabal', name: 'Cabal', group: 'Fazioni', terms: ['Cabal', 'cabal'], d: 'L’impero militare che un tempo dominava interi sistemi.' },
  { id: 'eliksni', name: 'Eliksni', group: 'Fazioni', terms: ['Eliksni', 'eliksni', 'Caduti', 'caduti'], d: 'Il popolo abbandonato dal Viaggiatore, diviso in Casate.' },
  { id: 'nove', name: 'I Nove', group: 'Fazioni', terms: ['Nove'], d: 'Entità misteriose al di là di Giove, di cui Xûr è l’emissario.' },
  // Luoghi
  { id: 'ultima-citta', name: 'Ultima Città', group: 'Luoghi', terms: ['Ultima Città'], d: 'L’ultimo rifugio dell’umanità, sotto il Viaggiatore.' },
  { id: 'citta-sognante', name: 'Città Sognante', group: 'Luoghi', terms: ['Città Sognante'], d: 'La città degli Insonni, intrappolata in una maledizione.' },
  { id: 'luna', name: 'La Luna', group: 'Luoghi', terms: ['Luna'], d: 'Dove l’Alveare si nascose e dove una piramide si risvegliò.' },
  { id: 'europa', name: 'Europa', group: 'Luoghi', terms: ['Europa'], d: 'La luna di ghiaccio di Giove e i segreti di Bray Exoscience.' },
  { id: 'neomuna', name: 'Neomuna', group: 'Luoghi', terms: ['Neomuna'], d: 'La città dei Nubiani, nascosta su Nettuno.' },
  { id: 'atollo', name: 'L’Atollo', group: 'Luoghi', terms: ['Atollo'], d: 'La fascia di asteroidi della regina Mara, e la sua frontiera selvaggia.' },
];

// Which entries name each category, once.
export function loreCategories(store) {
  if (store._loreCategories) return store._loreCategories;
  const A = loreArchive(store);
  const docs = [];
  for (const b of A.books) {
    const node = store.node(b.hash);
    chaptersOf(store, node).forEach((c, i) => c.lore && docs.push({ lore: c.lore, name: c.name, text: c.text, type: 'Capitolo', where: b.name, cover: b.cover, n: i + 1, season: b.season }));
  }
  for (const e of A.entries) {
    const text = store.getDef('DestinyLoreDefinition', e.lore)?.displayProperties?.description || '';
    docs.push({ lore: e.lore, name: e.name, text, type: e.type || 'Voce', where: e.item, icon: e.icon, season: e.season, tier: e.tier });
  }
  const byCat = new Map(), byEntry = new Map();
  for (const c of CATEGORIES) {
    const list = docs.filter(d => c.terms.some(t => d.text.includes(t) || d.name.includes(t))).map(({ text, ...d }) => d);
    byCat.set(c.id, list);
    for (const d of list) (byEntry.get(d.lore) || byEntry.set(d.lore, []).get(d.lore)).push(c.id);
  }
  const list = CATEGORIES.map(({ terms, ...c }) => ({ ...c, count: byCat.get(c.id).length })).filter(c => c.count);
  return (store._loreCategories = { list, byCat, byEntry });
}
