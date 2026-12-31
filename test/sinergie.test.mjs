// Prove della marcatura delle sinergie (genera / sfrutta). Si lanciano con: npm test
// Usano il catalogo già scaricato in data/: senza, si saltano.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { readPointer } from '../server/manifest.js';
import { Store } from '../server/db.js';

const pointer = readPointer(), skip = !pointer || !fs.existsSync(pointer.catalog) ? 'nessun catalogo in data/' : false;
const store = skip ? null : new Store(pointer);
const roles = (id, kw) => [...(store.keywordsFor(id).find(k => k.id === kw)?.roles || [])].sort().join('+');

const BLIND = { // id: [nome, ruolo giusto]
  1293395729: ['Mente elettrostatica', 'sfrutta'], 4037132132: ['Prova tracciante', 'sfrutta'],
  3277705905: ['Scintilla della luminosità', 'genera+sfrutta'], 1629848687: ['Convertitore di fase', 'genera+sfrutta'],
  2708585277: ['Assalto sismico', 'genera'], 3821409356: ['Ex Diris', 'genera'], 1992365846: ['Falene fedeli', 'genera'],
  1802135586: ['Tocco del Male', 'genera'], 2094939076: ['Caricamento corrotto', 'genera'], 3688534631: ['Fasce del Custode delle Falene', 'genera'],
  4184605701: ['Vesti dei Prassici', 'genera'], 3585856465: ['Fulgore fotonico', 'genera'], 611645145: ['Retinopatia', 'genera'],
  2094761202: ['Catalizzatore Grande Ouverture', 'genera'], 1408087975: ['Mirino dei tiratori', 'genera'],
};
for (const [id, [name, want]] of Object.entries(BLIND)) test(`Accecamento · ${name}: ${want}`, { skip }, () => assert.equal(roles(id, 'accecamento'), want));

const MORE = { // letture sbagliate trovate a mano
  2716335210: ['Colpo disorientante', 'accecamento', 'genera'], 4194622038: ['Corrente letale', 'accecamento', 'genera'], 593361146: ['Giunzioni sinaptiche', 'scossa', 'genera'],
  1969105489: ['Martello degli dei', 'scossa', 'genera'], 4079681314: ['Terza coda', 'scossa', 'genera'], 593361147: ['Matrice probabilistica', 'scossa', 'genera+sfrutta'],
  119041299: ['Pugni della distruzione, scosse secondarie', 'scossa', ''], 3459646241: ['Stordimento elementale', 'scossa', 'genera'], 3032599245: ['Granate disorientanti', 'accecamento', ''],
  3927963103: ['Rebbi conduttori', 'scossa', 'sfrutta'], 1629848687: ['Convertitore di fase, penalità ad arco', 'scossa', 'sfrutta'],
};
for (const [id, [name, kw, want]] of Object.entries(MORE)) test(`${name} · ${kw}: ${want || 'nessun ruolo'}`, { skip }, () => assert.equal(roles(id, kw), want));

test('Assalto sismico sfrutta Amplificazione', { skip }, () => assert.equal(roles(2708585277, 'amplificazione'), 'sfrutta'));
test('Retinopatia non parla di Innesco solare', { skip }, () => assert.equal(roles(611645145, 'innesco'), ''));
test('Scosse accecanti: genera Accecamento, sfrutta Scossa', { skip }, () => assert.deepEqual([roles(2903198433, 'accecamento'), roles(2903198433, 'scossa')], ['genera', 'sfrutta']));
test('Artista in fuga: genera Amplificazione', { skip }, () => assert.equal(roles(4177778015, 'amplificazione'), 'genera'));
test('Tempesta reboante e Carica contagocce', { skip }, () => {
  for (const id of [3218042543, 2633604463]) assert.deepEqual([roles(id, 'carica-fulmine'), roles(id, 'amplificazione')], ['genera', 'sfrutta']);
  for (const id of [1115162408, 511499160]) assert.equal(roles(id, 'carica-fulmine'), 'sfrutta');
});
test('Ombra Voltaica eredita dai perk possibili', { skip }, () => {
  const l = store.item(71057630).keywords, k = (id) => l.find(x => x.id === id);
  assert.deepEqual([...k('carica-fulmine')?.roles || []].sort(), ['genera', 'sfrutta']);
  assert.ok(k('amplificazione')?.roles.includes('sfrutta'));
  assert.equal(k('carica-fulmine').possible, true);
});
test('Ogni ruolo di Accecamento e Scossa ha una prova o una fonte', { skip }, () => {
  for (const kw of ['accecamento', 'scossa']) for (const m of store.marks(kw)) { assert.ok(m.prova || m.fonte === 'compendium', `${m.nome}: senza prova`); assert.ok(['confermato', 'dubbio'].includes(m.stato)); }
});
test('La pagina sinergie, il connettore e il builder dicono la stessa cosa', { skip }, async () => {
  const { honest, trueKws } = await import('../public/perk-needs.js');
  for (const kw of ['accecamento', 'scossa']) for (const m of store.marks(kw)) {
    const want = roles(m.perk_id, kw), text = store.keywordText(m.perk_id);
    for (const read of [honest, trueKws]) assert.equal([...(read(store.keywordsFor(m.perk_id, true), text).find(k => k.id === kw)?.roles || [])].sort().join('+'), want, m.nome);
  }
});
test('Il builder cita la frase giusta e una penalità ad arco basta', { skip }, async () => {
  const { asPiece, uses } = await import('../public/build-why.js');
  const p = (id) => asPiece({ hash: String(id), name: '', description: store.keywordText(id), marks: store.keywordsFor(id, true).filter(k => k.marked) }, 'manuf');
  assert.match(uses(p(1629848687), 'accecamento'), /penalità ad arco/);
  assert.equal(uses(p(1992365846), 'accecamento'), '');
  assert.match(uses(p(1293395729), 'scossa'), /scossi o accecati/);
});
test('Il builder non inventa ruoli su nessuna voce del catalogo', { skip }, async () => {
  const { honest, trueKws } = await import('../public/perk-needs.js');
  const all = store.cat.prepare("SELECT id, name FROM catalog WHERE tbl = 'DestinyInventoryItemDefinition' AND item_type = 19 AND redacted = 0 AND description <> '' AND plug_cat NOT LIKE '%skins%' AND plug_cat NOT LIKE '%shader%'").all();
  const mine = new Map(); for (const kw of MARKED) for (const m of store.marks(kw)) if (m.stato === 'confermato') { const k = m.perk_id + kw; mine.set(k, (mine.get(k) || new Set()).add(m.ruolo)); }
  for (const { id, name } of all) { const text = store.keywordText(id), kws = store.keywordsFor(id, true);
    for (const read of [honest, trueKws]) { const got = read(kws, text); for (const kw of MARKED) assert.equal([...(got.find(k => k.id === kw)?.roles || [])].sort().join('+'), [...(mine.get(id + kw) || [])].sort().join('+'), `${name} · ${kw}`); } }
});

// ---------- correzioni dopo il primo controllo ----------
const rows = (id, kw) => store.marks(kw).filter(m => String(m.perk_id) === String(id));
const REVIEW = {
  2724693746: ['Tocco del Male, intrinseca: non acceca', 'accecamento', ''], 2094939076: ['Caricamento corrotto', 'accecamento', 'genera'],
  1119449540: ['Resto sbagliato', 'scossa', 'sfrutta'], 561986700: ['Resto sbagliato migliorato', 'scossa', 'sfrutta'], 2883096195: ['Riadattamento Resto sbagliato', 'accecamento', 'sfrutta'], 1824496861: ['Catalizzatore Impatto Solare', 'accecamento', 'sfrutta'],
  2173046394: ['Colpo voltaico base', 'scossa', 'genera'], 1720528630: ['Colpo voltaico migliorato', 'scossa', 'genera'], 3764420437: ['Carica di aggregazione base', 'scossa', 'sfrutta'], 3192447905: ['Carica di aggregazione migliorata', 'scossa', 'sfrutta'],
  3725585710: ['Stella Polare', 'rallentamento', ''], 2174503023: ['Allineamento ad arco', 'rallentamento', ''],
};
for (const [id, [name, kw, want]] of Object.entries(REVIEW)) test(`Controllo · ${name} · ${kw}: ${want || 'nessun ruolo'}`, { skip }, () => assert.equal(roles(id, kw), want));
test('Ogni ruolo confermato ha la frase esatta', { skip }, () => { for (const kw of MARKED) for (const m of store.marks(kw)) if (m.stato === 'confermato') assert.ok(m.prova, `${m.nome} · ${kw}`); });

const { MARKED, hold } = await import('../public/keyword-marks.js');
const SUPER = (el) => ({ kind: 'super', el }), GRENADE = (el) => ({ kind: 'granata', el }), GUN = (el, type) => ({ kind: 'arma', el, type });
const COND = { // id: [nome, parola, ruolo, scena che non basta, scena che basta]
  2538516770: ['Catalizzatore Tassellazione', 'accecamento', 'genera', [SUPER('arco'), GRENADE('solare')], [GRENADE('arco')]],
  1142806944: ['Vespro Raggiato', 'accecamento', 'genera', [SUPER('solare'), GRENADE('arco')], [SUPER('arco')]],
  183430251: ['Spirito del Vespro', 'accecamento', 'genera', [SUPER('vuoto')], [SUPER('arco')]],
  74393640: ['Aspetto della resistenza', 'scossa', 'genera', [SUPER('stasi')], [SUPER('arco')]],
  2596646303: ['Rifrazione crudele', 'scossa', 'sfrutta', [GUN('arco', 'Pistola'), GUN('solare', 'Fucile laser')], [GUN('arco', 'Fucile laser')]],
  1844314558: ['Regalo di Commiato', 'accecamento', 'genera', [SUPER('solare')], [SUPER('arco')]],
  1656549672: ['Tocco del tuono', 'accecamento', 'genera', [{ kind: 'granata', el: 'arco', name: 'Granata a impulsi' }], [{ kind: 'granata', el: 'arco', name: 'Granata stordente' }]],
  611645151: ['Onda debilitante: le ondate sono della mossa finale', 'accecamento', 'genera', [{ kind: 'mod', name: 'Ondata ad arco' }, SUPER('stasi')], [SUPER('arco')]],
  1727069364: ['Scintilla della scossa', 'scossa', 'genera', [GRENADE('vuoto')], [GRENADE('arco')]],
};
for (const [id, [name, kw, role, no, yes]] of Object.entries(COND)) test(`Condizione · ${name}`, { skip }, () => {
  assert.ok(rows(id, kw).find(m => m.ruolo === role)?.condizione, 'la condizione è scritta');
  const on = (scene) => !!hold({ kws: store.keywordsFor(id, true) }, scene).kws.find(k => k.id === kw)?.roles.includes(role);
  assert.equal(on([]), false, 'niente nella build'); assert.equal(on(no), false, 'pezzo sbagliato'); assert.equal(on(yes), true, 'condizione soddisfatta');
});
test('Il builder lega due pezzi solo se la condizione è soddisfatta', { skip }, async () => {
  const { piece, links } = await import('../public/build-links.js');
  const make = (id, kind, extra = {}) => piece({ id: String(id), kind, name: store.item(id)?.name || String(id), text: store.keywordText(id), ...extra }, store.keywordsFor(id, true));
  const pairs = (scene) => { const vesper = hold(make(1142806944, 'armatura'), scene), mind = hold(make(1293395729, 'natura'), scene); return links(vesper, mind).some(l => l.topic === 'accecamento'); };
  assert.equal(pairs([]), false); assert.equal(pairs([SUPER('vuoto')]), false); assert.equal(pairs([SUPER('arco')]), true);
  assert.equal(pairs([{ kind: 'sotto', els: ['arco'], prism: false }]), true, 'sottoclasse dell\'arco: la super è per forza ad arco');
  assert.equal(pairs([{ kind: 'sotto', els: ['arco', 'solare'], prism: true }]), false, 'prismatica: la super è da scegliere');
});

test('Trappole di Rallentamento e Innesco solare', { skip }, () => {
  const roles = (id, kw) => store.keywordsFor(id, true).find(k => k.id === kw)?.roles || [];
  const by = (name, kw) => store.marks(kw).filter(m => m.nome === name && m.stato === 'confermato').map(m => m.ruolo).filter((r, i, l) => l.indexOf(r) === i).sort();
  assert.deepEqual(roles(3725585710, 'rallentamento'), [], 'Stella Polare: "rallentare il consumo della batteria"');
  for (const n of ['Allineamento ad arco', 'Corda ad alta tensione', 'Calcafuoco', 'Cupo raccolto', 'Raccolto glaciale', 'Raccolto tettonico', 'Mente elettrostatica', 'Combinazione del cormorano']) assert.deepEqual(by(n, 'rallentamento'), [], n);
  for (const n of ['Impatti cinetici', 'Notte senza stelle', 'Retinopatia', 'Aspetto del coraggio', 'Mente elettrostatica']) assert.deepEqual(by(n, 'innesco'), [], n);
  assert.deepEqual(by('Cupo osservatore', 'rallentamento'), ['genera']); assert.deepEqual(by('Assalto martellante', 'innesco'), ['genera']);
  assert.deepEqual(by('Fornace solare', 'innesco'), ['genera']); assert.deepEqual(by('Oscurità cauterizzata', 'rallentamento'), ['sfrutta']);
  assert.deepEqual(by('Tizzone della strinatura', 'innesco'), ['sfrutta']);
  for (const kw of ['accecamento', 'scossa', 'rallentamento', 'innesco']) for (const m of store.marks(kw)) assert.doesNotMatch(m.prova || '', /^[•:]/, m.nome);
});
test('Il perché si scrive sia per le parole marcate sia per quelle ancora da marcare', { skip }, async () => {
  const { uses, asPiece } = await import('../public/build-why.js');
  const mind = asPiece({ hash: '1293395729', name: 'Mente elettrostatica', description: store.keywordText(1293395729), kws: store.keywordsFor(1293395729, true) }, 'natura');
  assert.ok(uses(mind, 'accecamento'));
  for (const k of store.keywordsFor(1293395729, true)) assert.equal(typeof uses(mind, k.id), 'string', k.id);
});

// ---------- i sette punti del secondo controllo ----------
const { typeOf, idsOf, PATHS } = await import('../public/keyword-marks.js');
const WITH = (id, roles = ['genera']) => ({ kind: 'mod', name: `crea ${id}`, kws: [{ id, label: id, roles }] });
const live = (id, kw, role, scene) => !!hold({ kws: store.keywordsFor(id, true) }, scene).kws.find(k => k.id === kw)?.roles.includes(role);
const named = (name) => store.cat.prepare("SELECT id FROM catalog WHERE tbl = 'DestinyInventoryItemDefinition' AND item_type = 19 AND redacted = 0 AND name = ?").all(name).map(r => r.id);
test('1 · Supernova non parla di Rallentamento, Cristallo cosmico conduttivo sì', { skip }, () => {
  for (const id of [3117519997, 2311625536]) { assert.equal(roles(id, 'rallentamento'), ''); assert.equal(roles(id, 'indebolimento'), 'genera'); }
  assert.equal(roles(3117519996, 'rallentamento'), 'sfrutta');
});
test('1 · Ogni prova del Compendium ha lo stesso nome inglese del pezzo', { skip: skip || !fs.existsSync('data/english.json') }, async () => {
  const { norm } = await import('../server/compendium.js'), facts = JSON.parse(fs.readFileSync('server/compendium-facts.json', 'utf8'));
  const en = new Map(JSON.parse(fs.readFileSync('data/english.json', 'utf8')).tables.DestinyInventoryItemDefinition.map(([id, n]) => [String(id), n])); let n = 0;
  for (const [id, l] of Object.entries(facts)) for (const f of Object.values(l)) if (f.en) { n++; assert.equal(norm(f.en), norm(en.get(id)), id); }
  for (const m of MARKED.flatMap(k => store.marks(k))) if (m.fonte === 'compendium' && m.stato === 'confermato') assert.ok(facts[m.perk_id]?.[m.parola]?.en, `${m.nome}: manca il nome inglese`);
  assert.ok(n > 40, `controllate ${n} prove`);
});
test('1 · Il foglio del Compendium: un nome lungo non diventa la descrizione del pezzo sopra', async () => {
  const { extract } = await import('../server/compendium.js');
  const got = JSON.stringify(extract([['Supernova', 'x'], ['On Void Breach Pickup: weakening burst', ''], ['Conductive Cosmic Crystal', ''], ['Against Stasis-Debuffed Enemies: more damage', '']], new Map([['supernova', ['1']], ['conductivecosmiccrystal', ['2']]]), 'Artifact Perks'));
  assert.doesNotMatch(got, /Supernova[^}]*Stasis-Debuffed/);
});
test('2 · Ogni parola ha un tipo; Innesco e Frantumare sono eventi', () => {
  for (const id of MARKED) assert.ok(['penalità', 'potenziamento', 'evento', 'raccoglibile', 'oggetto'].includes(typeOf(id)), id);
  assert.deepEqual([typeOf('innesco'), typeOf('frantumare'), typeOf('bruciatura'), typeOf('radiante'), typeOf('sfere')], ['evento', 'evento', 'penalità', 'potenziamento', 'raccoglibile']);
  assert.deepEqual(idsOf('penalità', 'solare'), ['bruciatura']);
});
test('2 · "Penalità elementale" vale per Bruciatura, non per Innesco', { skip }, () => {
  for (const n of ['Carica di aggregazione', 'Resto sbagliato', 'Ignobili imprese', 'Ordigno accessorio', 'Rifrazione crudele', 'Frusta di Drengr']) for (const id of named(n)) assert.deepEqual([roles(id, 'innesco'), roles(id, 'bruciatura')], ['', 'sfrutta'], n);
  assert.deepEqual([roles(1824496861, 'innesco'), roles(1824496861, 'bruciatura')], ['', 'sfrutta'], 'Catalizzatore Impatto Solare');
  assert.deepEqual([roles(2835214900, 'innesco'), roles(2835214900, 'bruciatura')], ['', 'sfrutta'], 'Esecutore elegante prismatico');
  for (const kw of ['innesco', 'frantumare']) for (const m of store.marks(kw)) assert.doesNotMatch(m.prova || '', /^[^.]*penalità (?:elemental|solar|da stasi)[^.]*$/i, `${m.nome} · ${kw}`);
});
const P = (id, kws, extra = {}) => ({ id, kind: 'frammento', name: id, text: '', flows: [], kws: kws.map(([k, ...roles]) => ({ id: k, label: k, roles, marked: true, proof: Object.fromEntries(roles.map(r => [r, { text: `frase su ${k}`, src: 'gioco' }])) })), ...extra });
test('3 · I passaggi: Bruciatura porta a Innesco, Rallentamento a Congelamento, e pesano meno', async () => {
  const { links } = await import('../public/build-links.js'), { ties } = await import('../public/build-why.js');
  assert.deepEqual(PATHS, [['bruciatura', 'innesco'], ['rallentamento', 'congelamento']]);
  for (const [from, to] of PATHS) { const maker = P('A', [[from, 'genera']]), direct = P('C', [[to, 'genera']]), user = P('B', [[to, 'sfrutta']]);
    const l = links(maker, user), d = links(direct, user); assert.equal(l.length, 1); assert.deepEqual(l[0].via, [from, to]); assert.ok(l[0].weight < d[0].weight, 'più debole di uno diretto');
    assert.match(ties(user, [maker])[0].how, /In modo indiretto/); assert.equal(links(P('D', [[to, 'genera']]), P('E', [[from, 'sfrutta']])).length, 0, 'non vale al contrario'); }
});
test('3 · I passaggi non diventano ruoli', { skip }, () => { assert.equal(roles(4016776972, 'innesco'), '', 'Gioco dei coltelli applica Bruciatura, non Innesco'); });
const HOLDS = [ // nome, id, parola, ruolo, scena che non basta, scena che basta
  ['Falconeria celeste', 2663272110, 'innesco', 'genera', [{ kind: 'super', el: 'solare', name: 'Sbarramento affilato' }], [{ kind: 'super', el: 'solare', name: "Pistola d'oro - Tiratore" }]],
  ['Falconotte Celestiale', 1321354573, 'innesco', 'genera', [SUPER('arco')], [{ kind: 'super', el: 'solare', name: "Pistola d'oro - Colpo mortale" }]],
  ['Dita a forbice', 3666112472, 'innesco', 'sfrutta', [{ kind: 'natura', name: 'Abbattili' }, { kind: 'melee', name: 'Gioco dei coltelli' }], [{ kind: 'natura', name: 'Abbattili' }, { kind: 'melee', name: 'Gioco dei coltelli' }, WITH('radiante')]],
  ["Spata d'Ofide", 978537162, 'innesco', 'sfrutta', [{ kind: 'natura', name: 'Abbattili' }, WITH('radiante')], [{ kind: 'natura', name: 'Abbattili' }, { kind: 'melee', name: 'Gioco dei coltelli' }, WITH('radiante')]],
  ['Aspetto del coraggio', 2626922124, 'rallentamento', 'sfrutta', [GRENADE('stasi'), GUN('arco', 'Pistola')], [GRENADE('vuoto')]],
  ['Oscurità cauterizzata', 3459646240, 'rallentamento', 'sfrutta', [GUN('vuoto', 'Pistola')], [GUN('solare', 'Pistola')]],
  ['Torcia', 3547711349, 'rallentamento', 'sfrutta', [WITH('ristoro')], [WITH('radiante')]],
  ['Sussurro del capovolgimento', 2368990400, 'rallentamento', 'genera', [WITH('armatura-gelo', ['sfrutta'])], [WITH('armatura-gelo')]],
];
for (const [name, id, kw, role, no, yes] of HOLDS) test(`4 · Condizione · ${name}`, { skip }, () => { assert.equal(live(id, kw, role, []), false, 'niente'); assert.equal(live(id, kw, role, no), false, 'non basta'); assert.equal(live(id, kw, role, yes), true, 'basta'); });
test('4 · Una condizione su una parola chiave vale solo se chi la crea può farlo davvero', { skip }, () => {
  const need = (id) => [{ k: 'parola', ids: [id] }], chain = { kind: 'natura', name: 'crea se è Radiante', kws: [{ id: 'armatura-gelo', label: '', roles: ['genera'], when: { genera: need('radiante') } }] };
  assert.equal(live(2368990400, 'rallentamento', 'genera', [chain]), false); assert.equal(live(2368990400, 'rallentamento', 'genera', [chain, WITH('radiante')]), true);
  const loop = (a, b) => ({ kind: 'natura', name: a, kws: [{ id: a, label: '', roles: ['genera'], when: { genera: need(b) } }] });
  assert.equal(live(2368990400, 'rallentamento', 'genera', [loop('armatura-gelo', 'radiante'), loop('radiante', 'armatura-gelo')]), false, 'due pezzi che si aspettano a vicenda non partono');
});
test('4 · Chi vuole una parola chiave "mentre ce l\'hai" ha sempre la condizione', { skip }, () => {
  const LABEL = { amplificazione: 'Amplificazione', 'armatura-gelo': 'Armatura di gelo', 'maglia-intessuta': 'Maglia intessuta', divoramento: 'Divoramento', trascendenza: 'Trascendenza' };
  for (const [need, word] of Object.entries(LABEL)) for (const kw of MARKED) if (kw !== need) for (const m of store.marks(kw)) if (m.ruolo === 'genera' && m.fonte === 'gioco' && m.stato === 'confermato' && new RegExp(`^(?:Mentre|Quando) (?:hai|è attiv[ao]) ${word}, `).test(m.prova)) assert.ok(m.serve.some(n => n.k === 'parola' && n.ids.includes(need)), `${m.nome} · ${kw}: ${m.prova}`);
});
test('5 · Tocco invernale sfrutta Rallentamento, con la Granata del crepuscolo', { skip }, () => {
  assert.equal(roles(4184589900, 'rallentamento'), 'sfrutta');
  assert.equal(live(4184589900, 'rallentamento', 'sfrutta', [{ kind: 'granata', el: 'stasi', name: 'Granata dei ghiacciai' }]), false);
  assert.equal(live(4184589900, 'rallentamento', 'sfrutta', [{ kind: 'granata', el: 'stasi', name: 'Granata del crepuscolo' }]), true);
});
test('5 · Chi aumenta area, durata o danni di una parola la sfrutta', async () => {
  const { marksIn } = await import('../public/keyword-marks.js');
  for (const [kw, s] of [['invisibilita', 'Aumenta la durata di qualsiasi effetto di invisibilità.'], ['innesco', "Amplia l'area d'effetto dell'Innesco solare."], ['armatura-gelo', 'Aumenta la durata e il limite massimo di cariche di Armatura di gelo.'], ['sbrogliamento', 'Gli effetti di Sospensione, Sbrogliamento e Recisione applicati ai bersagli hanno durata maggiore.'], ['amplificazione', 'Aumenta la durata di Amplificazione.'], ['frantumare', 'I bersagli congelati subiscono più danni da Frantumazione.']]) assert.deepEqual(marksIn(kw, s).roles, ['sfrutta'], s);
});
test('6 · Scossa e stupore: una condizione sola, serve tutto insieme', { skip }, () => {
  const l = [1533272847, 2311625537].map(id => rows(id, 'scossa').filter(m => m.ruolo === 'genera')); for (const x of l) assert.equal(x.length, 1);
  assert.equal(l[0][0].condizione, l[1][0].condizione); assert.equal(l[0][0].serve.length, 3);
  const sub = { kind: 'sotto', els: ['arco'], prism: false }, solar = { kind: 'sotto', els: ['solare'], prism: false }, gun = GUN('arco', 'Pistola'), amp = WITH('amplificazione');
  for (const id of [1533272847, 2311625537]) { assert.equal(live(id, 'scossa', 'genera', [sub, gun]), false); assert.equal(live(id, 'scossa', 'genera', [solar, gun, amp]), false); assert.equal(live(id, 'scossa', 'genera', [sub, gun, amp]), true); }
});
test('7 · Carica di aggregazione base è marcata su tutte le penalità', { skip }, () => { for (const kw of idsOf('penalità')) assert.equal(roles(3764420437, kw), 'sfrutta', kw); });

// ---------- le altre parole ----------
const REST = [[4177778015, 'amplificazione', 'genera'], [362132292, 'ristoro', 'sfrutta'], [362132292, 'radiante', 'sfrutta'], [83039193, 'cura', 'sfrutta'], [2661180600, 'volatile', 'genera'], [2119325971, 'invisibilita', 'sfrutta'], [1399217, 'cristallo', 'genera'], [1399217, 'frantumare', ''], [2963428707, 'trascendenza', 'genera+sfrutta'], [1388734897, 'sfere', 'genera'], [3459646241, 'volatile', 'genera'], [3459646241, 'sbrogliamento', ''], [3459646241, 'congelamento', 'genera'], [375052468, 'bruciatura', '']];
for (const [id, kw, want] of REST) test(`Altre parole · ${store?.item(id)?.name || id} · ${kw}: ${want || 'nessun ruolo'}`, { skip }, () => assert.equal(roles(id, kw), want));
test('Le voci in dubbio non creano legami', { skip }, () => { for (const kw of MARKED) for (const m of store.marks(kw)) if (m.stato === 'dubbio' && !store.marks(kw).some(o => o.perk_id === m.perk_id && o.stato === 'confermato')) assert.equal(roles(m.perk_id, kw), '', m.nome); });
test('Medicamento: l\'effetto dipende dall\'arma che lo porta, non dalle altre', { skip }, () => {
  const gun = { kind: 'arma', element: 'solare', type: 'Fucile automatico', kws: store.keywordsFor(2980589453, true) }, other = GUN('stasi', 'Pistola');
  const got = hold(gun, [gun, other]).kws.filter(k => k.roles.includes('genera')).map(k => k.id); assert.ok(got.includes('ristoro')); assert.ok(!got.includes('armatura-gelo'));
});
test('Un pezzo non si lega con sé stesso', async () => { const { links } = await import('../public/build-links.js'); const x = P('X', [['scossa', 'genera', 'sfrutta']]); assert.deepEqual(links(x, x), []); });
test('"Con la tua super solare" chiede una super solare', { skip }, () => { for (const id of named('Tizzone della combustione')) for (const kw of ['innesco', 'pirospirito']) { assert.equal(live(id, kw, 'genera', [SUPER('vuoto')]), false); assert.equal(live(id, kw, 'genera', [SUPER('solare')]), true); } });
test('"Probabilità di curare te e gli alleati" crea Cura', { skip }, () => { for (const id of named('Medico superstrutturato')) assert.equal(roles(id, 'cura'), 'genera'); });

// ---------- i ruoli si sommano, e le decisioni definitive sui dubbi ----------
const needs = (id, kw, role) => rows(id, kw).filter(m => m.ruolo === role).flatMap(m => m.serve), BREAKABLE = JSON.stringify({ k: 'parola', ids: ['congelamento', 'cristallo'] });
test('I ruoli si sommano: chi crea una parola può anche sfruttarla', { skip }, () => {
  assert.equal(roles(4234468055, 'scossa'), 'genera+sfrutta');
  assert.equal(rows(4234468055, 'scossa').find(m => m.ruolo === 'sfrutta').prova, 'Infliggere Scossa ai bersagli nelle vicinanze ti dona resistenza ai danni.');
  assert.deepEqual([roles(83039193, 'ristoro'), roles(1656549675, 'carica-fulmine')], ['genera+sfrutta', 'genera+sfrutta']);
});
test('Nessuna correzione toglie un ruolo letto nel testo del gioco, tranne quelle decise a mano', { skip }, async () => {
  const { MANUAL } = await import('../server/marks.js'), { readGame } = await import('../public/keyword-marks.js');
  const known = new Set(['Telaio di supporto', 'Tempesta reboante (migliorata)', 'Lama dell\'Azione', 'Tempesta reboante', 'Fattore zero', 'Vedimi, sentimi', 'Evoluzione', 'Lampo d\'ispirazione', 'Un pizzico di Luce',
    'Decostruzione', 'Spaccatura', 'Armamenti d\'assedio Häkke', 'Colpo caricato', 'Pistola d\'oro - Tiratore', 'Pistola d\'oro - Colpo mortale']), lost = new Set();
  for (const m of MANUAL) for (const g of readGame(m.parola, store.keywordText(m.perk_id))) if (g.ruolo !== 'dubbio' && !roles(m.perk_id, m.parola).split('+').includes(g.ruolo)) lost.add(m.nome);
  assert.deepEqual([...lost].filter(n => !known.has(n)), []);
});
test('Le caratteristiche eliminate non sono marcate, le mod attuali sì', { skip }, () => {
  for (const kw of MARKED) for (const m of store.marks(kw)) assert.doesNotMatch(store.item(m.perk_id)?.type || store.cat.prepare('SELECT type_name t FROM catalog WHERE id = ? AND item_type = 19').get(m.perk_id)?.t || '', /eliminata/i, m.nome);
  for (const id of [310410239, 673846245, 1316177012, 2760701299, 3317098328, 3416944458]) assert.equal(roles(id, 'sfere'), '');
  for (const id of [2793473444, 3184690956, 2194294579, 1750845415, 1848187513, 3325390304, 4087056174]) assert.equal(roles(id, 'sfere'), 'sfrutta');
});
test('Imboscata del braccheggiatore, Abbastanza vicino e Punta intrecciata: le condizioni', { skip }, () => {
  const TRAP = 187655372, step = [{ k: 'pezzo', names: ['Schivata e fuga'] }];
  for (const kw of ['indebolimento', 'invisibilita']) assert.deepEqual(needs(TRAP, kw, 'genera'), step);
  for (const kw of ['divoramento', 'invisibilita', 'protezione-aggiuntiva']) { assert.match(roles(TRAP, kw), /sfrutta/); assert.deepEqual(needs(TRAP, kw, 'sfrutta'), []); }
  assert.equal(roles(1939153390, 'carica-fulmine'), 'genera+sfrutta');
  assert.deepEqual(needs(1939153390, 'carica-fulmine', 'genera'), [{ k: 'parola', ids: ['carica-fulmine'] }]);
  assert.equal(named('Punta intrecciata').length > 1, true);
  for (const id of named('Punta intrecciata')) assert.deepEqual(needs(id, 'maglia-intessuta', 'genera'), [{ k: 'sottoclasse', el: 'telascura' }]);
});
test('Le nuove condizioni valgono davvero nel builder', { skip }, () => {
  const kws = (id) => store.keywordsFor(id, true).filter(k => k.marked), piece = (id, kind, el = '') => ({ kind, el, name: store.item(id)?.name || store.cat.prepare('SELECT name FROM catalog WHERE id = ? AND item_type = 19').get(String(id)).name, kws: kws(id) });
  const has = (p, kw, scene) => !!hold(p, scene).kws.find(k => k.id === kw)?.roles.includes('genera');
  const trap = piece(187655372, 'aspetto', 'vuoto'), step = piece(187655373, 'aspetto', 'vuoto'), spike = piece(1680616210, 'melee', 'telascura'), close = piece(1939153390, 'pregio'), storm = piece(1656549675, 'aspetto', 'arco');
  assert.deepEqual([has(trap, 'indebolimento', [trap]), has(trap, 'indebolimento', [trap, step])], [false, true]);
  assert.deepEqual([has(spike, 'maglia-intessuta', [spike, { kind: 'sotto', els: ['telascura'], prism: false, kws: [] }]), has(spike, 'maglia-intessuta', [spike, { kind: 'sotto', els: ['telascura', 'arco'], prism: true, kws: [] }])], [true, false]);
  assert.deepEqual([has(close, 'carica-fulmine', [close]), has(close, 'carica-fulmine', [close, storm])], [false, true]);
  const slam = piece(2984351206, 'aspetto', 'solare'), winter = piece(1869939006, 'super', 'stasi');
  assert.deepEqual([has(slam, 'frantumare', [slam]), has(slam, 'frantumare', [slam, winter]), has(winter, 'frantumare', [winter])], [false, true, true]);
});
test('Chi genera Frantumare chiede Congelamento o un cristallo; chi infligge Frantumazione no', { skip }, () => {
  for (const m of store.marks('frantumare').filter(m => m.ruolo === 'genera')) {
    if (/infliggere loro Frantumazione/.test(m.prova)) continue;
    assert.ok(m.serve.some(n => n.k === 'parola' && n.ids.every(i => BREAKABLE.includes(i))), `${m.nome}: ${JSON.stringify(m.serve)}`);
  }
});
test('Distruggere un cristallo di stasi vale sia per Frantumare sia per il cristallo', { skip }, async () => {
  const { clarityText } = await import('../server/marks.js'); let n = 0;
  for (const id of new Set(['frantumare', 'cristallo'].flatMap(kw => store.marks(kw).map(m => m.perk_id)))) if (/shatter(?:ing|s) (?:a |three |any )?(?:frozen targets or )?(?:stasis )?crystals?/i.test(clarityText(id)) || /(?:distrugg|frantum)\p{L}* (?:un |i )?cristall\p{L} (?:di )?stasi/iu.test(store.keywordText(id))) {
    n++; assert.match(roles(id, 'cristallo'), /sfrutta/, id); assert.notEqual(roles(id, 'frantumare'), '', id); }
  assert.ok(n >= 10, String(n));
  for (const name of ['Rompighiaccio', 'Rubabrina', 'Raccolto in tributo']) for (const id of named(name)) if (rows(id, 'cristallo').length || rows(id, 'frantumare').length) assert.deepEqual([roles(id, 'frantumare'), roles(id, 'cristallo')], ['sfrutta', 'sfrutta'], name);
});
test('Versione base e migliorata: stessi ruoli e stesse condizioni, salvo differenze scritte nel testo', { skip }, async () => {
  const { readGame } = await import('../public/keyword-marks.js'), by = new Map(); let pairs = 0;
  for (const r of store.cat.prepare("SELECT id, name, type_name t FROM catalog WHERE item_type = 19 AND redacted = 0 AND type_name <> ''").all()) { const k = `${r.name}|${r.t.replace(/ migliorat[ao]$/, '')}`; (by.get(k) || by.set(k, []).get(k)).push(r); }
  const at = new Map(); for (const kw of MARKED) for (const m of store.marks(kw)) { const k = `${m.perk_id}|${kw}`; at.set(k, [...(at.get(k) || []), `${m.ruolo}/${m.stato} ${m.serve.map(n => JSON.stringify(n)).sort().join()}`].sort()); }
  for (const [name, l] of by) for (const plus of l.filter(r => / migliorat[ao]$/.test(r.t))) for (const base of l.filter(r => !/ migliorat[ao]$/.test(r.t))) { pairs++;
    for (const kw of MARKED) { const a = at.get(`${base.id}|${kw}`), b = at.get(`${plus.id}|${kw}`); if (!a && !b || JSON.stringify(a) === JSON.stringify(b)) continue;
      const say = (r) => readGame(kw, store.getDef('DestinyInventoryItemDefinition', r.id)?.displayProperties?.description || '').map(g => g.ruolo).sort().join('+'); assert.notEqual(say(base), say(plus), `${name} (${kw}): base ${base.id} ${a} · migliorata ${plus.id} ${b}`); } }
  assert.ok(pairs > 100, String(pairs));
});
test('Decisioni definitive: Colpo rapido sfrutta Indebolimento, gli altri dubbi sono "niente"', { skip }, () => {
  const quick = [...named('Colpo rapido'), 282266467, 3708253562]; assert.ok(quick.length >= 5); for (const id of quick) assert.equal(roles(id, 'indebolimento'), 'sfrutta', id);
  const none = { 'Animo del Viaggiatore': ['traccia-ionica', 'pirospirito', 'breccia'], 'Armamenti d\'assedio Häkke': ['cristallo'], Decostruzione: ['cristallo'], Spaccatura: ['cristallo'], 'Camminata intessuta': ['invisibilita'], 'Colpo caricato': ['bruciatura'],
    'Fonte curativa': ['protezione-aggiuntiva'], 'Forza inesorabile': ['protezione-aggiuntiva'], 'Pistola d\'oro - Colpo mortale': ['bruciatura'], 'Pistola d\'oro - Tiratore': ['bruciatura'], 'Protezione rigenerante': ['innesco'], 'Ricostruzione particellare': ['indebolimento'] };
  for (const [name, kws] of Object.entries(none)) { assert.ok(named(name).length, name); for (const id of named(name)) for (const kw of kws) assert.deepEqual(rows(id, kw), [], `${name} ${kw}`); }
  for (const kw of MARKED) assert.deepEqual(store.marks(kw).filter(m => m.stato === 'dubbio').map(m => m.nome), [], kw);
});

test('Un effetto che parte solo da ciò che produce il pezzo stesso non è "sfrutta"', { skip }, () => {
  const l = [...named('Telaio di supporto'), ...named('Pensiero dicotomico')]; assert.equal(l.length, 14);
  for (const id of l) assert.equal(roles(id, 'cura'), 'genera', id);
  assert.equal(roles(4234468055, 'scossa'), 'genera+sfrutta', 'Dono della certezza vale con la Scossa di qualsiasi fonte');
});
test('Duellante trascendente: genera e sfrutta Trascendenza, solo con la sottoclasse prismatica', { skip }, () => {
  const [id] = named('Duellante trascendente'), kw = 'trascendenza'; assert.equal(roles(id, kw), 'genera+sfrutta');
  const by = Object.fromEntries(rows(id, kw).map(m => [m.ruolo, m])); assert.equal(by.genera.fonte, 'clarity'); assert.match(by.genera.prova, /2\.5% energy to both Light and Dark Transcendence bars/);
  const sub = (els, prism) => [{ kind: 'sotto', els, prism }];
  for (const role of ['genera', 'sfrutta']) { assert.equal(by[role].condizione, 'sottoclasse prismatica');
    assert.equal(live(id, kw, role, []), false); assert.equal(live(id, kw, role, sub(['vuoto'], false)), false); assert.equal(live(id, kw, role, sub(['vuoto', 'arco'], true)), true); }
});
test('"Shattering a Stasis Crystal": Rompighiaccio, Rubabrina e Raccolto in tributo sfruttano Frantumare e Cristallo di stasi', { skip }, () => {
  for (const id of [2848175214, 1955165503, 2617553311, 3782773412]) for (const kw of ['frantumare', 'cristallo']) { assert.equal(roles(id, kw), 'sfrutta', `${id} ${kw}`); assert.ok(rows(id, kw).every(m => m.stato === 'confermato')); }
});

const OWN = { ristoro: /Ristoro/, amplificazione: /Amplificazione/, 'protezione-aggiuntiva': /protezione aggiuntiva/, 'armatura-gelo': /Armatura di gelo/, sbrogliamento: /sbrogliant/ };
test('Telaio di supporto: ogni versione ha solo le parole del proprio testo', { skip }, () => {
  for (const id of named('Telaio di supporto')) { const text = store.getDef('DestinyInventoryItemDefinition', id).displayProperties.description;
    for (const [kw, re] of Object.entries(OWN)) assert.equal(roles(id, kw), re.test(text) ? 'genera' : '', `${id} ${kw}`); }
  assert.deepEqual(store.keywordsFor(2799967529).filter(k => k.roles.length).map(k => k.id).sort(), ['armatura-gelo', 'cura']);
});
test('Perk con lo stesso nome e testi diversi: nessuno prende la parola di un\'altra versione', { skip }, async () => {
  const { readGame } = await import('../public/keyword-marks.js'), by = new Map(), bad = [];
  for (const kw of MARKED) for (const m of store.marks(kw)) (by.get(m.nome) || by.set(m.nome, new Map()).get(m.nome)).set(`${m.perk_id}|${kw}`, m);
  const said = (kw, id) => readGame(kw, store.keywordText(id)).some(g => g.ruolo !== 'dubbio');
  for (const [nome, l] of by) for (const [k, m] of l) { const kw = k.split('|')[1]; if (said(kw, m.perk_id) || m.fonte === 'clarity') continue; // Clarity descrive proprio quella versione
    if ([...l.values()].some(o => o.parola === kw && o.perk_id !== m.perk_id && said(kw, o.perk_id))) bad.push(`${nome} ${m.perk_id} ${kw}`); }
  assert.deepEqual(bad, []);
  assert.deepEqual([roles(1328115224, 'recisione'), roles(2596646301, 'recisione')], ['', 'genera']);
  for (const kw of ['bruciatura', 'ristoro']) assert.deepEqual([roles(1444664836, kw), roles(2979486801, kw)], ['', 'genera']);
});
test('Le schede dicono la condizione accanto alla parola, nel sito e nel connettore', { skip }, async () => {
  const { rolesWhen } = await import('../public/keyword-marks.js'), { runTool } = await import('../server/mcp-tools.js');
  const at = (id, kw) => rolesWhen(store.item(id).keywords.find(k => k.id === kw));
  assert.deepEqual(at(1321354573, 'innesco'), [{ roles: ['genera'], when: 'solo con Pistola d\'oro' }]);
  assert.deepEqual(at(187655372, 'invisibilita'), [{ roles: ['genera'], when: 'solo con Schivata e fuga' }, { roles: ['sfrutta'], when: '' }]);
  assert.deepEqual(at(187655372, 'indebolimento'), [{ roles: ['genera'], when: 'solo con Schivata e fuga' }]);
  assert.deepEqual(at(2963428707, 'trascendenza'), [{ roles: ['genera', 'sfrutta'], when: 'solo con sottoclasse prismatica' }]);
  const words = async (id) => JSON.parse((await runTool(store, 'scheda', { nome: String(id) })).content[0].text).parole_chiave;
  assert.deepEqual(await words(1321354573), ['Innesco solare (genera; solo con Pistola d\'oro)']);
  assert.deepEqual(await words(2963428707), ['Trascendenza (genera, sfrutta; solo con sottoclasse prismatica)']);
  assert.ok((await words(187655372)).includes('Invisibilità (genera; solo con Schivata e fuga | sfrutta)'));
  for (const kw of MARKED) for (const m of store.marks(kw)) if (m.serve.length && m.stato === 'confermato') { const k = store.keywordsFor(m.perk_id).find(x => x.id === kw); assert.ok(k.cond?.[m.ruolo]?.startsWith('solo con'), `${m.nome} ${kw}`); }
});

test('L\'armatura esotica dice quale super o abilità le serve, e il parere avvisa quando manca', { skip }, async () => {
  const { exoticNeeds, answered, wakes, asleep } = await import('../public/exotic-needs.js');
  const kind = (t) => /^(super|abilità super)/i.test(t) ? 'super' : /^granata/i.test(t) ? 'granata' : /^corpo a corpo/i.test(t) ? 'melee' : /^natura/i.test(t) ? 'natura' : '', el = (t) => ['arco', 'solar', 'vuoto', 'stasi', 'telascura'].find(e => t.toLowerCase().includes(e))?.replace('solar', 'solare') || '';
  const check = (exo, subs, want, says) => {
    const pieces = subs.flatMap(name => { const id = store.cat.prepare('SELECT id FROM catalog WHERE name=? AND item_type=16').all(name).map(r => r.id).find(i => store.item(i)?.sockets?.length), plugs = store.item(id).sockets.flatMap(c => c.sockets).flatMap(s => s.plugs), prism = plugs.some(p => /prismatic/i.test(p.type || '')), own = prism ? '' : plugs.map(p => el(p.type || '')).find(Boolean); return plugs.filter(p => kind(p.type || '')).map(p => ({ kind: kind(p.type), name: p.name, el: el(p.type) || own, subs: [name] })); });
    const text = store.item(exo).perks?.map(p => p.description).concat(store.item(exo).sockets.flatMap(c => c.sockets).flatMap(s => s.plugs).map(p => p.effect || p.description || '')).join('\n'), needs = exoticNeeds({ text }, pieces);
    assert.deepEqual(needs.map(n => n.say), says); assert.deepEqual(subs.filter(s => answered(needs, pieces, s).length), want);
    const good = pieces.find(p => needs[0].fits(p)), bad = pieces.find(p => p.kind === 'super' && !needs.some(n => n.fits(p)));
    assert.equal(asleep(needs, [bad]), true); assert.equal(asleep(needs, [good]), false); assert.equal(wakes(needs, [], good).weight, 1000); assert.equal(wakes(needs, [], bad), null);
  };
  check(3960926756, ['Pistolero', 'Predatore della notte', 'Cacciatori prismatici'], ['Pistolero', 'Cacciatori prismatici'], ['Pistola d\'oro']);
  check(368733543, ['Pistolero', 'Fulminatore'], ['Fulminatore'], ['Bastone ad arco']);
  check(4165710258, ['Sentinella', 'Behemoth'], ['Behemoth'], ['una super da stasi']);
  check(508515818, ['Pistolero', 'Fulminatore', 'Revenant'], ['Fulminatore', 'Revenant'], ['una super da stasi o ad arco']);
});
