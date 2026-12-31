// Riduce il Compendium della community ai soli fatti che servono alla marcatura (ruolo, secondi, quantità), senza copiarne le frasi.
// La frase si tiene solo dove è l'unica prova: senza, il ruolo resterebbe in dubbio. Le voci della scheda "Exotic Weapons" descrivono l'arma intera, non un suo perk: si saltano.
// Serve data/compendium.json (COMPENDIUM=1). Uso: node scripts/fatti-compendium.mjs
import fs from 'node:fs';
import { MARKED } from '../public/keyword-marks.js';
import { factsFrom, buildMarks } from '../server/marks.js';
import { readPointer } from '../server/manifest.js';
import { Store } from '../server/db.js';
import { norm } from '../server/compendium.js';

// Il nome inglese della riga deve essere quello del pezzo, e la scheda deve parlare di pezzi di quel tipo: "Bastion" è un aspetto e anche un'arma,
// "Knife Trick" un'abilità e un'emote. Un nome uguale su un oggetto di un altro tipo non è una prova.
const CLASS = /^(?:hunter|titan|warlock|shared)\./, KIND = { 'Weapon Perks': /^(?:frames|origins|barrels|magazines|grips|stocks|scopes|bowstrings|arrows|blades|guards|hafts|batteries|tubes|bursts|rails|bolts|catalysts|intrinsics|perks|v\d+.*(?:weapon|trait|origin|magazine|barrel|frame|catalyst))/i, 'Artifact Perks': /^artifact_perks$/, 'Exotic Class': /intrinsics|exotic/i, 'Armor Mods': /^enhancements|build_perk|armor/i, 'Armor Perks': /armor|intrinsics|enhancements/i };
const kindOk = (tab, def) => def?.itemType === 2 ? /^Exotic Armors$/.test(tab) : def?.itemType !== 19 ? false : tab === 'Exotic Armors' ? /intrinsics|exotic/i.test(def.plug.plugCategoryIdentifier) : KIND[tab] ? KIND[tab].test(def.plug.plugCategoryIdentifier) : CLASS.test(def.plug.plugCategoryIdentifier);
const store = new Store(readPointer()), english = JSON.parse(fs.readFileSync(new URL('../data/english.json', import.meta.url), 'utf8')).tables.DestinyInventoryItemDefinition, EN = new Map(english.map(([id, name]) => [id, name]));
const skipped = [];
const { items } = JSON.parse(fs.readFileSync(new URL('../data/compendium.json', import.meta.url), 'utf8')), out = {};
for (const [id, all] of Object.entries(items)) {
  const def = store.getDef('DestinyInventoryItemDefinition', id), list = all.filter(x => x.tab !== 'Exotic Weapons' && (norm(x.name) === norm(EN.get(id)) && kindOk(x.tab, def) || void skipped.push(`${x.tab}: ${x.name} ≠ ${EN.get(id)} (${def?.plug?.plugCategoryIdentifier || def?.itemType})`)));
  for (const kw of MARKED) { const f = factsFrom(kw, list.map(x => x.text).join('\n')); if (f) (out[id] ||= {})[kw] = { ...f, en: list[0].name, scheda: list[0].tab }; }
}
console.log(`Scartate ${skipped.length} voci abbinate a un oggetto di un altro tipo:\n${[...new Set(skipped)].join('\n')}`);
const only = new Set(buildMarks(store, out).rows.filter(r => r.fonte === 'compendium').map(r => `${r.perk_id}|${r.parola}|${r.ruolo}`));
for (const [id, l] of Object.entries(out)) for (const [kw, f] of Object.entries(l)) { for (const r of f.ruoli) if (!only.has(`${id}|${kw}|${r}`)) delete f.prova[r]; if (!Object.keys(f.prova).length) { delete f.prova; delete f.en; delete f.scheda; } }
fs.writeFileSync(new URL('../server/compendium-facts.json', import.meta.url), `{\n${Object.keys(out).sort((a, b) => a - b).map(id => `  "${id}": ${JSON.stringify(out[id])}`).join(',\n')}\n}\n`);
console.log(`${Object.keys(out).length} voci con fatti dal Compendium`);
