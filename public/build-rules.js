// Come ragiona il builder: prima cosa chiede l'attività, poi quali strumenti si hanno per rispondere.
// Principi, soglie e numeri vengono dal video "Loadout Masterclass" di Aegis (19 dicembre 2026), riscritti a parole nostre:
// sono l'opinione di un giocatore esperto e valgono per il gioco di quel momento. A ogni grande aggiornamento vanno riletti.
// Le mod si riconoscono dal nome italiano, come le parole chiave in server/keywords.js.
// Lo usano la pagina del builder e lo strumento "crea_build" per Claude.

export const SOURCE = { title: 'Loadout Masterclass', author: 'Aegis', url: 'https://www.youtube.com/watch?v=Re8O9nyPajU' };

// ---------- cosa chiede il gioco ----------

export const USES = {
  l: { label: 'Un po\' ovunque', hint: 'Esplorare, pattuglie e attività tranquille: ripulisce in fretta e si cura da sola.' },
  i: { label: 'Incontro e meccaniche', hint: 'Ripulire, restare in vita e fare le meccaniche, tenendo da parte le munizioni per il boss.' },
  d: { label: 'Danni al boss', hint: 'Solo la fase danni: qui quasi nessun nemico muore, contano arma, super e potenziamenti.' },
  g: { label: 'Combatto con le granate', hint: 'La build gira attorno alle granate, che devono tornare di continuo.' },
  p: { label: 'Combatto corpo a corpo', hint: 'La build gira attorno al corpo a corpo potenziato, che deve tornare di continuo.' },
};
export const NEEDS = {
  o: 'Tanti nemici tra una meccanica e l\'altra', s: 'Danni continui da reggere', e: 'Molti nemici potenti o miniboss', h: 'Bersagli da colpire molte volte',
  m: 'Munizioni pesanti da conservare per il boss', b: 'Equipaggiamento bloccato', c: 'Lancio la super per fare danni',
};
// La super da danni ha senso solo nella fase danni, le altre richieste solo fuori.
export const needsFor = (use) => use === 'd' ? ['c', 's', 'h', 'b'] : ['o', 's', 'e', 'h', 'm', 'b'];
export const THREATS = { v: ['Vuoto', 'Resistenza vuoto'], l: ['Solare', 'Resistenza solare'], a: ['Arco', 'Resistenza arco'], g: ['Stasi', 'Resistenza alla stasi'],
  t: ['Telascura', 'Resistenza alla telascura'], f: ['Da lontano', 'Resistenza ai danni da cecchino'], n: ['Da vicino', 'Resistenza ai danni corpo a corpo'] };

// Obiettivi nell'ordine Armi, Salute, Classe, Granata, Super, Corpo a corpo; "order" va dalla statistica più importante.
export function goals(use, needs = '') {
  if (use === 'd') return needs.includes('c') ? { t: [200, 0, 70, 0, 200, 0], order: '042351' } : { t: [200, 0, 100, 0, 0, 0], order: '023541' };
  if (use === 'g') return { t: [100, 0, 100, 200, 70, 70], order: '302541' };
  if (use === 'p') return { t: [100, 0, 100, 70, 70, 200], order: '502341' };
  return { t: [200, 0, 100, 70, 70, 70], order: '023541' };
}

// ---------- armi ----------

// Sottotipi di Bungie, uguali in ogni lingua.
const T = { hand: 9, auto: 6, shotgun: 7, machine: 8, rocket: 10, fusion: 11, sniper: 12, scout: 14, sidearm: 17, sword: 18, linear: 22, grenade: 23, smg: 24, trace: 25, bow: 31, glaive: 33, pulse: 13 };
// Esotiche che valgono per un ruolo preciso più di quanto dica il loro tipo. Nomi italiani.
export const EXOTIC_ROLES = {
  'Coro di Uno': ['clear', 'hits', 'elite'], 'Messaggero Morto': ['clear'], Gjallarhorn: ['clear', 'boss'], 'Soffio del Leviatano': ['boss'],
  'Caccia Immobileterna': ['boss'], Verità: ['boss'], 'Lama Prassica': ['boss', 'live'], 'Lama dell\'Azione': ['live'],
};
export const ROLE_LABEL = { clear: 'ripulire', hits: 'colpire molte volte', elite: 'nemici potenti', boss: 'danni al boss', live: 'restare in vita' };
const microMissile = (w) => [T.pulse, T.sidearm].includes(w.sub) && w.ammo === 2;
export const support = (w) => /telaio di supporto/i.test(w.frame || '');
export function rolesOf(w) {
  if (w.exotic && EXOTIC_ROLES[w.name]) return EXOTIC_ROLES[w.name];
  const out = [];
  if (microMissile(w)) out.push('clear', 'elite');
  if (w.sub === T.machine) out.push('clear', 'hits');
  if (w.sub === T.grenade && w.ammo === 2) out.push('clear');
  if ([T.trace, T.auto, T.smg].includes(w.sub)) out.push('hits');
  if ([T.sniper, T.shotgun, T.fusion, T.linear].includes(w.sub) && w.ammo === 2) out.push('elite');
  if (w.sub === T.glaive || support(w)) out.push('live');
  if (w.ammo === 3) out.push('boss');
  return out;
}

const ELEMENTS = [['cinetica', /cinetic/], ['arco', /\barco\b/], ['solare', /\bsolar[ei]\b/], ['vuoto', /\bvuoto\b/], ['stasi', /\bstasi\b/], ['telascura', /\btelascura\b/]];
export const elementsIn = (s) => ELEMENTS.filter(([, re]) => re.test(s)).map(([e]) => e);
const TAIL = { cinetica: 'cinetic', arco: 'ad arco', solare: 'solare', vuoto: 'da vuoto', stasi: 'da stasi', telascura: 'da telascura' };

// ---------- controllo ----------

const WEAPON_MOD = /^(assorbimento|combo assorbimento|puntamento|caricatore|destrezza|anti-sussulto|generazione munizioni|fondina|picco|saccheggiatore)\b/i;
const RESIST = /^(resistenza|smorzatore)/i, FINISHER = /^(mossa finale|fine potenziata)/i, SURGE = /^picco/i, FONT = /^fonte di/i;
const NEEDS_KILLS = /^(assorbimento|combo assorbimento|cercatore|ricognitore|saccheggiatore|mossa finale|razziatore|mano pesante|potenza di fuoco|polveri alle armi|mani in alto)/i;
export const SURVIVE = { ristoro: 'Ristoro', cura: 'Cura', divoramento: 'Divoramento', 'protezione-aggiuntiva': 'Protezione aggiuntiva', 'maglia-intessuta': 'Maglia intessuta', 'armatura-gelo': 'Armatura di gelo', invisibilita: 'Invisibilità' };
export const ORB_FRAGMENTS = ['Scintilla dell\'amplificazione', 'Tizzone della meraviglia', 'Filo della saggezza', 'Sussurro dei vincoli'];
// Effetti che colpiscono più nemici insieme: con questi i gruppi li ripulisce la sottoclasse.
const CLEARS = ['innesco', 'scossa', 'volatile', 'sbrogliamento', 'frantumare', 'carica-fulmine', 'tessutoide', 'bruciatura'];
const HEAVY_AMMO = /^(cercatore|ricognitore) di munizioni pesanti/i, HEAVY_PERKS = ['Doni dall\'oltrespazio', 'Oro dal piombo'];

// Armi citate da una caratteristica del manufatto: se la build non ne ha nessuna, quella caratteristica non fa niente.
const PERK_WEAPONS = [[/\bfalcion[ei]\b/, [T.glaive]], [/fucil[ei] automatic/, [T.auto]], [/\barchi\b|\bun arco\b/, [T.bow]], [/fucil[ei] di precisione/, [T.sniper]], [/\bspad[ae]\b/, [T.sword]],
  [/mitragliatric/, [T.machine]], [/lanciarazzi/, [T.rocket]], [/lanciagranate/, [T.grenade]], [/fucil[ei] a fusione/, [T.fusion, T.linear]], [/fucil[ei] laser/, [T.trace]], [/da ricognizione/, [T.scout]],
  [/cannon[ei] portatil/, [T.hand]], [/mitragliett/, [T.smg]], [/fucil[ei] a impulsi/, [T.pulse]], [/\barm[ai] da supporto/, [T.sidearm]], [/fucil[ei] a pompa/, [T.shotgun]]];
export function idlePerk(perk, weapons) {
  if (!weapons.length) return null;
  const text = (perk.description || '').toLowerCase().replace(/\[[^\]]*\]\s?/g, ''), first = text.split(/\.\s|\n/)[0];
  const kinds = /corpo a corpo|granata,|sei radiante/.test(first) && !/falcion/.test(first) ? [] : PERK_WEAPONS.filter(([re]) => re.test(first)).flatMap(([, s]) => s);
  if (kinds.length) return weapons.some(w => kinds.includes(w.sub)) ? null : 'parla di un tipo di arma che non hai nella build';
  // "armi da telascura o da stasi": ne basta una. "Arma allineata alla super" vale per qualunque elemento.
  // Ma "le armi cinetiche creano un'esplosione dell'elemento corrispondente alla super" vuole proprio armi cinetiche: lì corrisponde l'esplosione.
  if (/allineat|corrispond/.test(text.replace(/(?:esplosione|ondata|danni) (?:dell'elemento )?corrispondent\w+/g, ''))) return null;
  const elements = elementsIn([...text.matchAll(/\barm[ai] ((?:cinetic\w+|solar\w+|ad arco|da \w+)(?: o (?:da \w+|ad arco|solar\w+))?)/g)].map(m => m[1]).join(' '));
  return elements.length && !weapons.some(w => elements.includes(w.element)) ? 'parla di armi di un elemento che non hai nella build' : null;
}

/**
 * Guarda la build come farebbe un giocatore esperto. Torna { cover, checks }:
 *   cover: per ogni richiesta dell'attività, chi nella build risponde ([] se nessuno);
 *   checks: [{ level: 'bad' | 'tip', text, area: 'armi' | 'mod' | 'manuf' | 'sotto' | 'stat' }], prima quello che spreca un posto, poi quello su cui ragionare.
 * b: { use, needs, threats, weapons: [{ name, sub, ammo, element, frame, exotic }], mods: { slot: [{ name }] },
 *      art: [{ name, description }], parts: [{ name, type, produces: [id parola chiave] }], targets: [6 numeri] }
 */
export function reviewBuild({ use = '', needs = '', threats = '', weapons = [], mods = {}, art = [], parts = [], targets = [] }) {
  const all = Object.values(mods).flat().map(m => m.name), count = new Map(), checks = [];
  for (const n of all) count.set(n, (count.get(n) || 0) + 1);
  let area = 'armi'; // la parte della build di cui parla il controllo
  const say = (level, text) => checks.push({ level, text, area }), bad = (t) => say('bad', t), tip = (t) => say('tip', t);
  const some = (re) => all.some(n => re.test(n)), many = (re) => all.filter(n => re.test(n)).length;
  const roles = weapons.map(w => [w, rolesOf(w)]), who = (r) => roles.filter(([, l]) => l.includes(r)).map(([w]) => w.name);
  const damage = use === 'd', fight = !!use && !damage;

  // ---------- copertura ----------
  const clearing = parts.filter(p => p.produces?.some(k => CLEARS.includes(k))).map(p => p.name);
  const alive = parts.filter(p => p.produces?.some(k => SURVIVE[k])).map(p => p.name);
  const answers = {
    // Una fonte sola di Scossa o Innesco non basta a dire "ai gruppi ci penso io": ne servono due.
    o: () => [...who('clear'), ...(['g', 'p'].includes(use) ? ['le tue abilità'] : clearing.length > 1 ? clearing.slice(0, 3) : [])],
    s: () => [...who('live'), ...alive],
    e: () => who('elite'), h: () => who('hits'),
    m: () => [...new Set([...all.filter(n => HEAVY_AMMO.test(n)), ...art.filter(p => HEAVY_PERKS.includes(p.name)).map(p => p.name)])],
    // Senza poter cambiare arma servono insieme chi ripulisce e chi fa danni al boss.
    b: () => who('boss').length && (who('clear').length || who('hits').length) ? [...new Set([...who('clear'), ...who('hits'), ...who('boss')])] : [],
    c: () => all.filter(n => n === 'Fonte di super'),
  };
  const missing = {
    o: 'Nessuna arma adatta ai gruppi. Le più versatili sono i fucili a impulsi e le armi da supporto con micro-missili.',
    s: 'Niente nella build ti cura o ti protegge. Cerca un aspetto, un frammento o un\'arma che lo faccia: un\'arma difensiva vale più di altri danni.',
    e: 'Nessuna arma da danni concentrati. Un fucile di precisione speciale o un\'arma con micro-missili abbatte in fretta i nemici potenti.',
    h: 'Nessuna arma con tanti colpi. I micro-missili finiscono subito: per questi bersagli serve un fucile laser.',
    m: 'Niente produce munizioni pesanti. Parti da un Cercatore e un Ricognitore di munizioni pesanti sul casco.',
    b: 'Con l\'equipaggiamento bloccato servono insieme un\'arma per i gruppi e una per il boss: ne manca almeno una.',
    c: 'Se la super fa danni, porta la statistica Super verso 200: le Fonti di super sul casco servono a questo.',
  };
  const cover = needsFor(use).filter(k => needs.includes(k)).map(k => {
    const by = [...new Set(answers[k]())], ok = by.length > 0 || (k === 'c' && targets[4] >= 200);
    return { need: k, label: NEEDS[k], ok, by, text: ok ? '' : missing[k] };
  });
  if (damage && weapons.length && !who('boss').length) bad('Nessuna arma da danni al boss: di solito è quella pesante.');

  // ---------- armi ----------
  const quick = who('hits');
  if (quick.length > 1) tip(`${quick.join(' e ')} fanno lo stesso lavoro. Ha senso solo se una copre una situazione in cui l'altra è scomoda; se no, usa quel posto per una debolezza della build.`);
  const primary = weapons.filter(w => w.ammo === 1 && !w.exotic && !support(w));
  // Una primaria accanto a un'arma speciale è normale anche tra gli esperti; due vogliono dire che manca chi fa danni.
  if (fight && primary.length && !weapons.some(w => w.ammo === 2) && !['g', 'p'].includes(use)) tip(`${primary.map(w => w.name).join(' e ')} usa munizioni primarie: nei contenuti difficili un'arma speciale fa quasi sempre lo stesso lavoro meglio, se hai munizioni.`);

  // ---------- mod che non fanno niente ----------
  area = 'mod';
  if (weapons.length) {
    const have = new Set(weapons.map(w => w.element));
    for (const n of count.keys()) {
      const el = WEAPON_MOD.test(n) ? elementsIn(n.toLowerCase()) : [];
      if (el.length && !el.some(e => have.has(e))) bad(`${n}: nessuna delle tue armi è di quell'elemento, quindi non fa niente.`);
    }
  }
  if (damage) {
    const idle = [...count.keys()].filter(n => NEEDS_KILLS.test(n));
    if (idle.length) bad(`${idle.join(', ')}: ${idle.length > 1 ? 'servono' : 'serve'} a chi uccide o raccoglie munizioni, e nella fase danni non succede quasi mai. ${idle.length > 1 ? 'Il loro posto è' : 'Il suo posto è'} nella versione per l'incontro.`);
  }
  const finishers = [...count.keys()].filter(n => FINISHER.test(n));
  if (finishers.length > 1) bad(`${finishers.join(' e ')}: si contendono la stessa Carica di armatura. Tienine una sola.`);

  // ---------- copie in più ----------
  for (const [n, c] of count) {
    if (/^caricatore/i.test(n) && c > 1) bad(`${n} ×${c}: la prima copia fa quasi tutto (il 15% di tempo in meno), le altre aggiungono pochissimo. Ne basta una.`);
    else if (/^destrezza/i.test(n) && c > 1) tip(`${n} ×${c}: la prima copia toglie il 20% del tempo di cambio, ogni altra solo il 5%.`);
    else if (/^(innervazione|invigorimento|isolamento)$/i.test(n) && c > 1) bad(`${n} ×${c}: dalla seconda copia rende l'1-2% di energia. Meglio affiancarle Assoluzione o Sfere di recupero.`);
    else if (RESIST.test(n) && c > 2) bad(`${n} ×${c}: la terza copia rende poco. Due al massimo, e l'ultimo posto contro un'altra minaccia.`);
    // Una copia sola è la scelta più comune nelle build da incontro; il dubbio nasce con due, o in una build che vive di abilità.
    else if (/^(mano pesante|potenza di fuoco)$/i.test(n) && (c === 2 || (c === 1 && use === (/^mano/i.test(n) ? 'p' : 'g')))) tip(`${n}: con ${c === 1 ? 'una copia' : 'due copie'} crea una sfera ogni ${c === 1 ? 10 : 5} secondi, con tre una al secondo. ${c === 1 ? 'Se la build vive di quell\'abilità, prova a metterne tre.' : 'O ne metti tre, o ne basta una.'}`);
  }

  // ---------- mod deboli oggi ----------
  if (some(/^ripartenza/i)) tip('Le mod Ripartenza consumano tutta la Carica di armatura per poca energia, e spengono Picchi e Fonti. Di solito c\'è di meglio.');
  if (some(/^rinforzi di emergenza|^fonte di salute/i)) tip('Sul busto una mod di resistenza protegge di più, e sempre: Rinforzi di emergenza e Fonte di salute rendono meno del posto che occupano.');
  if (some(/^anti-sussulto/i)) tip('Anti-sussulto: difficile notarne l\'effetto. Una resistenza sullo stesso pezzo si sente di più.');
  if (some(/^fondina/i)) tip('Le Fondine impiegano circa 25 secondi a riempire un caricatore e non valgono per tutte le armi: solo se non hai di meglio.');
  if (some(/^recupero$/i)) tip('Recupero cura pochissimo. Già meglio, che fa ripartire la rigenerazione, costa uguale.');
  if (fight && some(/^fonte di super$/i) && targets[4] < 100 && !parts.some(p => p.superLoop)) tip('Fonte di super fuori dalla fase danni toglie posto alle mod per le munizioni, che lì rendono di più.');
  if (fight && many(SURGE) > 2 && !some(/^dilatazione temporale$/i)) tip(`${many(SURGE)} Picchi dell'arma: contro i nemici comuni il 10% in più si nota poco. Uno basta, il resto a munizioni e Carica di armatura. Se li tieni, affiancali a Dilatazione temporale sull'oggetto di classe: durano di più.`);

  // ---------- cosa manca ----------
  const chest = mods.chest || [];
  if (use && all.length && !chest.some(m => RESIST.test(m.name))) bad('Nessuna resistenza sul busto: sono tra le mod più importanti, perché riducono i danni senza chiederti niente. Parti da Smorzatore concussivo.');
  for (const t of Object.keys(THREATS)) if (threats.includes(t) && !chest.some(m => m.name === THREATS[t][1])) tip(`Minaccia "${THREATS[t][0]}": sul busto manca ${THREATS[t][1]}.`);
  if (damage && all.length && many(SURGE) < 3) tip(`Nella fase danni servono tre Picchi dell'elemento della tua arma principale: ora ${many(SURGE) ? `ne hai ${many(SURGE)}` : 'non ne hai'}.`);
  if (fight && all.length && !all.some(n => SURGE.test(n) || FONT.test(n))) tip('Se poi passi a un loadout con Picchi o Fonti, perdi la Carica di armatura accumulata. Per conservarla tieni almeno una Fonte o un Picco anche qui.');

  // ---------- manufatto e frammenti ----------
  area = 'manuf';
  for (const p of art) { const why = idlePerk(p, weapons); if (why) tip(`${p.name} (manufatto): ${why}. Probabilmente non la noterai.`); }
  area = 'sotto';
  for (const p of parts) if (ORB_FRAGMENTS.includes(p.name)) tip(`${p.name}: crea al massimo una sfera ogni 10 secondi, e di sfere oggi ce ne sono già tante. Un altro frammento si nota di più.`);

  // ---------- statistiche ----------
  area = 'stat';
  if (use && targets.some(Boolean)) {
    if (['i', 'd'].includes(use) && targets[0] < Math.max(...targets)) tip('Armi è quasi sempre la statistica che rende di più per punto: di solito va portata per prima verso 200.');
    if (targets[1] > 0) tip('Salute è l\'ultima statistica su cui investire: gli stessi punti rendono di più altrove.');
  }
  return { cover, checks: checks.sort((a, b) => (a.level === 'tip') - (b.level === 'tip')) };
}

// ---------- mod consigliate ----------

/**
 * Un punto di partenza per ogni pezzo: { slot: [nomi] }. Quasi ovunque restano 3 punti di energia per una mod da +10.
 * La Fonte tra le mod da incontro serve anche a non perdere la Carica di armatura passando al loadout dei danni.
 * L'arma principale è quella che nel ruolo scelto fa più lavoro.
 */
export function suggestMods({ use, needs = '', threats = '', weapons = [], cls, element = '' }) {
  const damage = use === 'd', rate = (w) => { const r = rolesOf(w); return damage ? (r.includes('boss') ? 4 : 0) + (w.exotic ? 1 : 0) : (r.includes('clear') ? 4 : 0) + (r.includes('hits') ? 2 : 0) + (w.exotic ? 1 : 0) - (w.ammo === 3 ? 3 : 0); };
  const main = [...weapons].sort((a, b) => rate(b) - rate(a))[0], other = weapons.find(w => w !== main && w.element !== main?.element && (damage || w.ammo !== 1));
  // Le versioni armoniche valgono per le armi dello stesso elemento della super e costano 1-2 punti in meno: gli esperti le usano quasi sempre.
  const HARMONIC = { Assorbimento: 'armonico', Caricatore: 'armonico', Saccheggiatore: 'armonico', Puntamento: 'armonico', Destrezza: 'armonica' };
  const of = (word, w, kinetic = 'cinetico') => !w ? null : `${word} ${w.element === 'cinetica' ? kinetic : element && w.element === element && HARMONIC[word] ? HARMONIC[word] : TAIL[w.element]}`;
  const surge = main && `Picco dell'arma ${main.element === 'cinetica' ? 'cinetica' : TAIL[main.element]}`;
  const asked = [...threats].map(t => THREATS[t]?.[1]).filter(Boolean);
  // Senza minacce indicate il danno più comune è quello delle esplosioni.
  // Senza minacce indicate: esplosioni, vuoto e arco, il terzetto che torna in quasi tutte le build studiate. Costa 7 e lascia posto alla mod da +10.
  const chest = [...new Set([...asked.slice(0, 2), 'Smorzatore concussivo', ...asked.slice(2), 'Resistenza vuoto', 'Resistenza arco'])].slice(0, 3);
  const out = damage ? {
    helmet: needs.includes('c') ? Array(3).fill('Fonte di super') : [of('Puntamento', main), 'Amici potenti'],
    arms: [of('Caricatore', main), of('Destrezza', other || main, 'cinetica')],
    legs: Array(3).fill(surge), classItem: ['Attrazione potente', 'Distribuzione'],
  } : {
    helmet: [of('Assorbimento', main), 'Cercatore di munizioni pesanti', 'Ricognitore di munizioni pesanti'],
    arms: use === 'g' ? Array(3).fill('Potenza di fuoco') : use === 'p' ? Array(3).fill('Mano pesante') : [of('Caricatore', main), 'Attacco concentrato', 'Fonte di corpo a corpo'],
    // Su chi vive di abilità contano le sfere raccolte; sugli altri munizioni e Carica di armatura.
    legs: use === 'g' ? ['Assoluzione', 'Innervazione', 'Sfere di recupero'] : use === 'p' ? ['Assoluzione', 'Invigorimento', 'Sfere di recupero'] : [of('Saccheggiatore', main), 'Guadagni sui guadagni'],
    classItem: ['Attrazione potente', 'Dilatazione temporale', 'Mossa finale speciale'],
  };
  out.chest = chest;
  return Object.fromEntries(Object.entries(out).map(([s, l]) => [s, l.filter(Boolean)]));
}

// ---------- bonus dei set ----------

// [hash del set, pezzi, perché]. I nomi arrivano dal manifest.
export const SETS = {
  l: [['2751989785', 2, 'resistenza a ogni sfera raccolta'], ['3120219904', 4, 'resistenza quasi continua, senza dover uccidere']],
  i: [['3090557911', 2, 'munizioni: rende con Ricordo di Oryx'], ['305091568', 2, 'munizioni dai nemici potenti'], ['2687807560', 2, 'resistenza da un nemico potente ogni tanto'],
    ['2751989785', 2, 'resistenza a ogni sfera raccolta'], ['3120219904', 4, 'resistenza quasi continua, senza dover uccidere'], ['894715166', 2, 'resistenza alle esplosioni'], ['741162535', 4, 'sfere a chi fa danni continui, senza uccidere']],
  d: [['741162535', 4, 'una sfera ai piedi ogni 5 secondi: la scelta normale'], ['1523985791', 4, 'per chi cambia arma di continuo']],
  g: [['1490136267', 4, 'energia e resistenza alternando armi di Luce e Oscurità'], ['1507061013', 4, 'per chi raccoglie molti elementali o grovigli'], ['2751989785', 2, 'resistenza a ogni sfera raccolta']],
  p: [['774717709', 2, 'acceca chi hai vicino'], ['2751989785', 2, 'resistenza a ogni sfera raccolta'], ['1490136267', 4, 'energia e resistenza alternando armi di Luce e Oscurità']],
};

// ---------- manufatti ----------

// Sette alloggiamenti: due per il primo grado, tre fino al secondo, due per qualsiasi grado.
export const ART_SLOTS = [1, 1, 2, 2, 2, 3, 3];
// Ci stanno tutte insieme? grades: il grado di ogni caratteristica scelta.
export const artFits = (grades) => grades.length <= 7 && grades.filter(g => g >= 2).length <= 5 && grades.filter(g => g >= 3).length <= 2;
// Per cosa si sceglie ognuno. Chiave: hash dell'oggetto manufatto.
export const ARTIFACT_USE = {
  1014202826: { d: 'Revisione A499, Lama Prassica, fucili a pompa cinetici', i: 'Scossa, corpo a corpo da vuoto, armi cinetiche' },
  2180638678: { d: 'Caccia Immobileterna, spade', i: 'Innesco solare, prismatico; una resistenza utile a tutti' },
  23349941: { d: 'archi, tessutoidi', i: 'tessutoidi, raccoglibili elementali' },
  1504442987: { d: 'super ad arco', i: 'armi da vuoto e Coro di Uno, falcioni da difesa, munizioni pesanti' },
  3518286241: { d: 'lanciarazzi, attività in solitaria', i: 'lanciarazzi' },
  1770364095: { d: 'lanciagranate, armi ad arco', i: 'stasi, tracce ioniche, lanciagranate; cura a ogni sfera' },
  3821685388: { d: 'super non ad arco né da telascura, fucili a fusione', i: 'telascura, fucili laser, mitragliatrici, energia della super' },
};
