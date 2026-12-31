// Chi genera una parola chiave e chi la sfrutta, letto frase per frase. Un ruolo esiste solo se una frase lo prova:
// quello che non si capisce è "dubbio" e non crea collegamenti, quello che è solo nominato non conta.
//   genera:  l'effetto applica o crea la parola chiave.
//   sfrutta: togliendo la parola chiave dal resto della build, l'effetto perde qualcosa.
// Lo usano il server (server/marks.js) e i builder nel browser, che così danno sempre la stessa risposta.

// Il tipo dice come si comporta la parola:
//   penalità: sta sul bersaglio. "Penalità solare", "elementale" o "di sottoclasse" vale solo per queste.
//   potenziamento: sta su di te. evento: succede e finisce lì (Innesco solare, Frantumare). raccoglibile: si crea e si raccoglie.
//   oggetto: si crea sul campo e lavora da solo o si distrugge (cristalli, macchie solari, tessutoidi).
// Inglese della community: come si dice che un effetto lo dà e come si dice che lo usa.
const enPen = (verb, noun, past, more = '') => ({ make: new RegExp(`\\b${verb}\\b|\\b(?:appl(?:y|ies|ying)|inflict(?:s|ing)?|grant(?:s|ing)?|gain(?:s|ing)?)\\b[^.]{0,40}\\b${noun}\\b(?!ed)`, 'giu'), use: new RegExp(`\\b${past}\\b|\\b${noun} (?:kills?|damage|ticks?)\\b${more}`, 'giu') });
const enBen = (n) => ({ make: new RegExp(`\\b(?:grant(?:s|ing)?|giv(?:es|ing)|gains?|provid(?:es|ing)|receives?|appl(?:y|ies|ying)|activates?|become|makes? (?:you|allies)|get|turns? you)\\b[^.:]{0,45}\\b${n}\\b`, 'giu'), use: new RegExp(`\\b(?:while|when|if|whilst)\\b[^.,:]{0,30}\\b${n}\\b|\\b${n} (?:kills?|is active)\\b|\\b(?:^|•\\s*|\\b(?:upon|on|after|or|when) )(?:gaining|receiving|activating|becoming)\\b[^.:]{0,20}\\b${n}\\b|\\bif you have an? [^.(]*buff \\([^)]*\\b${n}\\b`, 'giu') });
const enPick = (n) => ({ make: new RegExp(`\\b(?:creat(?:es?|ing)|generat(?:es?|ing)|spawn(?:s|ing)?|drops?|produces?|leaves?)\\b[^.:]{0,45}\\b${n}\\b`, 'giu'), use: new RegExp(`\\b(?:pick(?:ing|s)?[- ]?up|collect(?:ing|s)?|absorb(?:ing|s)?)\\b[^.:]{0,40}\\b${n}\\b|\\b${n}[- ]pick[- ]?ups?\\b`, 'giu') });
const enObj = (n, use) => ({ make: enPick(n).make, use });
// Per ogni parola: nome, participio ("bersagli accecati"), aggettivo ("esplosione accecante"), verbo. Scossa vale solo con la maiuscola:
// "scosse secondarie" è un terremoto. In italiano sono anche parole comuni: ogni eccezione qui sotto viene da una frase vera.
const WORDS = {
  accecamento: { el: 'arco', type: 'penalità', noun: /\baccecament[oi]\b/giu, part: /\baccecat[oiae]\b/giu, adj: /\baccecant[ei]\b/giu, verb: /\bacc(?:ec(?:a|ano|hi|ando|are|and?ol[oiae]|arl[oiae])|echi(?:no)?)(?!\p{L})/giu,
    en: { make: /\bblinds\b|\bblinding\b|\b(?:appl(?:y|ies|ying)|inflict(?:s|ing)?) (?:arc )?blind\b|\bshockwaves blind\b|\bexplosions blind\b|\bblind for\b/giu, use: /\bblinded\b/giu } },
  scossa: { el: 'arco', type: 'penalità', noun: /\bScoss[ae]\b/gu, part: /\bscoss[oi]\b/giu,
    en: { make: /\bjolts\b(?! chain)|\bjolting\b(?! (?:feedback|shot))|\b(?:appl(?:y|ies|ying)|inflict(?:s|ing)?) jolt\b|\bas jolt\b/giu, use: /\bjolted\b|\bjolt kills\b/giu } },
  // "Rallentare il consumo della batteria" o "la velocità d'estrazione" non è l'effetto: conta solo se a rallentare è un bersaglio.
  rallentamento: { el: 'stasi', type: 'penalità', noun: /(?<!campo di )\brallentament[oi]\b/giu, part: /(?<!non ancora )\brallentat[oiae]\b/giu, adj: /\brallentant[ei]\b/giu, verb: /\brallent(?:a|ano|i|ando|are|and?ol[oiae]|arl[oiae])(?!\p{L})(?! (?:leggermente |notevolmente )?(?:(?:il|la|lo|le|i|gli|un|una) |l')(?!\S*(?:bersagl|combattent|guardian|avversar|nemic)))/giu, field: /(?:aument|ampli|allarg|estend)\p{L}* (?:il|la|lo) (?:campo|area|raggio|zona) di rallentamento/iu,
    en: { make: /\bslows\b(?! down)|\bslowing burst\b|\b(?:appl(?:y|ies|ying)|inflict(?:s|ing)?)\b[^.]{0,30}\bslow\b(?!ing)|\bslow stacks?\b|\bx?\d+x? (?:stasis )?slow\b/giu, use: /(?<!speed is )\bslowed\b/giu } },
  // Nei testi italiani l'Innesco è anche "incendia i bersagli". "Innesco a iniezione" è il nome di un perk.
  innesco: { el: 'solare', type: 'evento', noun: /\binnesc(?:o|hi)\b(?! a iniezione)/giu, verb: /\bincend(?:ia|iano|iare|iando|iarl[oiae]|iandol[oiae])(?!\p{L})/giu,
    en: { make: /\bignites?\b|\b(?:triggers?|causes?|causing|triggering|creates?) (?:a |an )?(?:immediate |solar |instant )*ignitions?\b/giu, use: /\bignition(?:s)? (?:and scorch )?(?:kills?|damage|blast|have|deal|apply|grants?|that occur)\b|\b(?:kills? with|by an|with) ignitions?\b/giu } },
  amplificazione: { el: 'arco', type: 'potenziamento', noun: /\bAmplificazione\b/gu, en: enBen('amplified') },
  'traccia-ionica': { el: 'arco', type: 'raccoglibile', noun: /\btracc(?:ia|e) ionic(?:a|he)\b/giu, en: enPick('ionic traces?') },
  'carica-fulmine': { el: 'arco', type: 'potenziamento', noun: /\bcaric(?:a|he) di fulmine\b/giu, en: enBen('bolt charges?(?: stacks?)?') },
  bruciatura: { el: 'solare', type: 'penalità', noun: /\bbruciatur[ae]\b/giu, part: /\bbruciat[oiae]\b/giu, verb: /\bbruci(?:a|ano|ando|are|andol[oiae]|arl[oiae])(?!\p{L})(?! chi )/giu, common: true,
    en: { make: /\bscorches\b|\bscorching\b|\b(?:appl(?:y|ies|ying)|inflict(?:s|ing)?|adds?)\b[^.]{0,40}\bscorch\b(?!ed)|\b\d+x? (?:\[[^\]]*\] )?scorch(?: stacks?)?\b/giu, use: /\bscorched\b|\bscorch (?:kills?|damage|ticks?)\b/giu } },
  radiante: { el: 'solare', type: 'potenziamento', noun: /(?<!(?:sfere|calore|scheggia|armi equipaggiate) )\bradiant[ei]\b/giu, adj: /(?<=armi equipaggiate )\bradianti\b/giu, en: enBen('radiant') },
  ristoro: { el: 'solare', type: 'potenziamento', noun: /\bRistoro\b/gu, en: enBen('restoration(?: x ?\\d)?') },
  cura: { el: 'solare', type: 'potenziamento', noun: /\bCura\b(?! alla| gli)/gu, verb: /(?<!\b(?:la|della|alla|di|con|una|prenditi) )\bcur(?:a|ano|i|ando|are|arti|andoti|andol[oiae]|arl[oiae])(?!\p{L})|\bCura(?= (?:alla|gli) )|\bCur(?:are|ando)\b|(?<=\bdi )curare\b|\b(?:ti|vi) guarisc(?:e|ono)\b/gu, en: enBen('cure(?: x ?\\d)?') }, // "La cura rapida aumenta i danni": sono i colpi dell'arma stessa, non una Cura della build
  pirospirito: { el: 'solare', type: 'raccoglibile', noun: /\bpirospirit[oi]\b/giu, en: enPick('firesprites?') },
  'macchia-solare': { el: 'solare', type: 'oggetto', noun: /\bmacchi[ae] solar[ei]\b/giu, en: enObj('sunspots?', /\b(?:inside|standing in|enter(?:ing)?|while in|within|touching)\b[^.]{0,14}\bsunspots?\b/giu) },
  volatile: { el: 'vuoto', type: 'penalità', noun: /\bvolatilità(?!\p{L})|\bproiettili volatili\b/giu, part: /(?<!proiettili )\bvolatil[ei]\b/giu,
    en: { make: /\b(?:appl(?:y|ies|ying)|inflict(?:s|ing)?|mak(?:es?|ing)|grant(?:s|ing)?|gain(?:s|ing)?|becomes?|turns?)\b[^.]{0,50}\bvolatile\b/giu, use: /\bvolatile (?:targets?|enem\w+|explosions?|detonations?|kills?|combatants?)\b/giu } },
  indebolimento: { el: 'vuoto', type: 'penalità', noun: /\bindebolimento\b/giu, part: /\bindebolit[oiae]\b/giu, adj: /\bindebolent[ei]\b/giu, verb: /\bindebol(?:isc(?:e|ono)|ire|endo|irl[oiae]|endol[oiae])(?!\p{L})/giu, en: enPen('weakens|weakening', 'weaken', 'weakened') },
  soppressione: { el: 'vuoto', type: 'penalità', noun: /\bsoppressione\b/giu, part: /\bsoppress[oiae]\b/giu, verb: /\bsopprim(?:e|ono|ere|endo)(?!\p{L})/giu, en: enPen('suppresses|suppressing', 'suppress(?:ion)?', 'suppressed') },
  invisibilita: { el: 'vuoto', type: 'potenziamento', noun: /\binvisibilità(?!\p{L})/giu, part: /\binvisibil[ei]\b(?! sul radar)/giu, en: enBen('invisib(?:le|ility)') },
  divoramento: { el: 'vuoto', type: 'potenziamento', noun: /\bDivoramento\b/gu, en: enBen('devour') },
  breccia: { el: 'vuoto', type: 'raccoglibile', noun: /\bbrecc(?:ia|e) da vuoto\b/giu, en: enPick('(?:void )?breach(?:es)?') },
  // "Bersagli con protezione aggiuntiva": quella ce l'ha il nemico.
  'protezione-aggiuntiva': { el: 'vuoto', type: 'potenziamento', noun: /(?<!bersagli con |beneficiano di )\bprotezion[ei] aggiuntiv[ae]\b/giu, en: enBen('overshields?') },
  congelamento: { el: 'stasi', type: 'penalità', noun: /\bcongelamento\b/giu, part: /\bcongelat[oiae]\b/giu, adj: /\bcongelant[ei]\b/giu, verb: /\bcongel(?:a|ano|i|ando|are|andol[oiae]|arl[oiae])(?!\p{L})/giu, en: enPen('freezes|freezing|freeze (?:enemies|targets|combatants)', 'freeze', 'frozen') },
  // "Il martello si frantuma" non è l'effetto. "Granate frantumanti" è un nome.
  frantumare: { el: 'stasi', type: 'evento', noun: /\bfrantumazione\b/giu, part: /\bfrantumat[oiae]\b/giu, verb: /(?<!si )\bfrantum(?:a|ano|i|ando|are|arl[oiae]|andol[oiae])(?!\p{L})/giu, en: { make: /\bshatters\b|\bshattering\b(?! (?:a|the|frozen|stasis|crystals|enemies|targets))/giu, use: /\bshatter(?:ed)? (?:damage|kills?|explosions?|bursts?)\b|\b(?:on|upon) shatter|\bshattering (?:a|the|frozen|stasis|crystals|enemies|targets)\b/giu } },
  cristallo: { el: 'stasi', type: 'oggetto', noun: /\bcristall[oi] (?:di ?stasi)\b|\bfrantumare i cristalli\b(?! di)/giu, en: enObj('(?:stasis )?crystals?', /\b(?:shatter|destroy|break)(?:s|ing)?\b[^.]{0,30}\bcrystals?\b|\b(?:to|against)\b[^.]{0,20}\bcrystals?\b/giu) },
  'armatura-gelo': { el: 'stasi', type: 'potenziamento', noun: /\bArmatura di gelo\b/gu, en: enBen('frost armor') },
  sbrogliamento: { el: 'telascura', type: 'penalità', noun: /\bsbrogliamento\b|\bproiettili sbrogliant[ie]\b/giu, part: /\bsbrogliat[oiae]\b/giu, verb: /\bsbrogli(?:a|ano|ando|are|andol[oiae]|arl[oiae])(?!\p{L})/giu, en: enPen('unravels|unraveling', 'unravel(?:ing)?', 'unraveled') },
  // "Mirare a mezz'aria ti sospende", "ne sospendono il conto alla rovescia", "l'effetto è sospeso" non sono l'effetto.
  sospensione: { el: 'telascura', type: 'penalità', noun: /\bsospensione\b/giu, part: /(?<!effetto è )\bsospes[oiae]\b/giu, adj: /\bsospendent[ei]\b/giu, verb: /(?<!\b(?:ti|ne) )\bsospend(?:e|i|ono|endo|ere|endol[oiae])(?!\p{L})/giu, en: enPen('suspends|suspending', 'suspend', 'suspended') },
  recisione: { el: 'telascura', type: 'penalità', noun: /\brecisione\b/giu, part: /\brecis[oiae]\b/giu, verb: /\brecid(?:e|ono|ere|endo|endol[oiae])(?!\p{L})/giu, en: enPen('severs|severing', 'sever', 'severed') },
  tessutoide: { el: 'telascura', type: 'oggetto', noun: /(?<!granat[ae] di )\btessutoid[ei]\b/giu, en: enObj('threadlings?', /\bthreadlings? (?:damage|hits?|kills?|deal|gain|have|travel)\b/giu) },
  'maglia-intessuta': { el: 'telascura', type: 'potenziamento', noun: /\bMaglia intessuta\b/gu, en: enBen('woven mail') },
  sfere: { el: '', type: 'raccoglibile', noun: /\bsfer[ae] di potere\b/giu, en: enPick('orbs? of power') },
  trascendenza: { el: 'prismatico', type: 'potenziamento', noun: /\btrascendenza\b/giu, en: { make: /\b(?:grant|gain|generat|provid|refund)\w*\b[^.]{0,45}\btranscenden(?:t|ce)[^.]{0,20}energy\b/giu, use: /\b(?:while|when|during|on)\b[^.,:]{0,25}\btranscend(?:ent|ed|ence)\b/giu } },
};
export const MARKED = Object.keys(WORDS);
export const typeOf = (id) => WORDS[id]?.type || '';
export const idsOf = (type, el) => MARKED.filter(k => WORDS[k].type === type && (!el || WORDS[k].el === el));
/** Da una parola si arriva a un'altra: abbastanza Bruciatura fa partire l'Innesco solare, abbastanza Rallentamento congela. Non è un ruolo: chi applica la prima non genera la seconda, ma ci porta. */
export const PATHS = [['bruciatura', 'innesco'], ['rallentamento', 'congelamento']];
// Le categorie: "penalità ad arco" sono Accecamento e Scossa insieme, "penalità elementali" tutte. Gli eventi come l'Innesco non ci sono.
const PEN_IT = (el) => new RegExp(`penalità (?:(?:ad |dell'|da |della |di |del )?(?:arco|solar[ei]|vuoto|stasi|telascura) (?:e|o) )?(?:ad |dell'|da |della |del |di )?${el === 'solare' ? 'solar' : el}|penalità elemental|penalità di sottoclasse|penalità dell'elemento corrispondente${/stasi|telascura/.test(el) ? '|penalità dell\'oscurità' : '|penalità della luce'}`, 'giu');
const BEN_IT = (el) => new RegExp(`benefici(?:o)? (?:elementale |elementali )?(?:(?:ad |dell'|da |della |del )?(?:arco|solar[ei]|vuoto|stasi|telascura)(?:,| o) )*(?:ad |dell'|da |della |del )?${el === 'solare' ? 'solar' : el}`, 'giu');
const RAC_IT = /raccoglibil[ei] elementa\p{L}+/giu;
const groupIt = (W) => W.type === 'penalità' ? PEN_IT(W.el) : W.type === 'potenziamento' && EN[W.el] ? BEN_IT(W.el) : W.type === 'raccoglibile' && W.el ? RAC_IT : null;
const EN = { arco: 'arc', solare: 'solar', stasi: 'stasis', vuoto: 'void', telascura: 'strand' };
const cached = (f) => { const m = new Map(); return (k) => m.has(k) ? m.get(k) : m.set(k, f(k)).get(k); }; // le espressioni si preparano una volta sola
const GROUP_EN = cached((W) => W.type !== 'penalità' ? /$^/ : new RegExp(`\\b${EN[W.el]}(?: or \\w+)?[- ](?:elemental )?debuff|(?<!(?:arc|solar|stasis|void|strand|matching)[- ])\\belemental(?:ly)?[- ]debuff`, 'iu'));

const tidy = (t) => t.replace(/\[Arco\]\s?(?:arco\b)?/g, (m) => /arco$/.test(m) ? 'arco' : '').replace(/\[[^\]]*\]\s?/g, '').replace(/[’‘]/g, '\'').replace(/^[•\s]+/, '').replace(/\s+/g, ' ').trim();
export const phrases = (t = '') => [...new Set(t.split(/(?<=[.!?])\s+|\n+/).map(tidy).filter(Boolean))];

const GIVE = /\b(?:infligg\p{L}*|inflitt\p{L}*|dotat\p{L}*|contribui\p{L}*|applic(?!azion)\p{L}*|rend(?:e|ono|endo\p{L}*|a|ere|i)|provoc\p{L}*|caus\p{L}*|confer\p{L}*|forn[ie]\p{L}*|cre(?:a|ano|ando|are|i|erà|ata|ato)|gener(?:a|ano|ando|are|i|ata|ato)|scaten\p{L}*|sprigion\p{L}*|produc\p{L}*|emett\p{L}*|rilasci\p{L}*|innesc(?!o\b|hi\b)\p{L}*|evoc\p{L}*|deton\p{L}*|spar(?:a|ano|ando|are)|subi(?:scono|sce|rà|ranno)|otten\p{L}*|ottien\p{L}*|garant\p{L}*|diffond\p{L}*|trasform\p{L}*|divent\p{L}*|lasci(?:a|ano|are|ando)|liber(?:a|ano|ando)|guadagn\p{L}*|accumul(?:a|i|ano|ate)|(?<!(?:è|sono) )attiv(?:a|ano|are|arti|i)|ricev(?:e|ono|i)|sostitui\p{L}*|avvol(?:ge|gono|ti|to)|circonda\p{L}*|genererà|offr(?:e|ono))(?!\p{L})/giu;
// La frase dice quando succede, non che cosa succede.
const WHEN = /\b(?:quando|mentre|se|dopo aver|finché|ogni volta che|finchè|durante|al termine|all'attivazione|prima di)\b[^,]*$/iu;
const ON_TARGET = /\b(?:contro|attraverso|(?:affett|afflitt|colpit)\p{L} d\p{L}+|colpi di grazia (?:con|sui|su)|uccisioni (?:di|con)|danni (?:\p{L}+ )?a(?:i|gli|l|lle|lla|d| un| una)?|frantum\p{L}*|distrugg\p{L}*|sparare a|passano sull\p{L}+|inflitti d\p{L}+)(?!\p{L})[^,]*$/iu;
// "Sconfiggere un bersaglio scosso ti fornisce…": la frase comincia con quello che fai, e finché non arriva il verbo è ancora la condizione.
const DEED = /(?:^|[,;:] )(?:poi |inoltre |ora )?\p{L}+(?:are|ere|ire|rre|arsi|ersi)(?!\p{L})[^;]*$/iu;
const MAIN = /\b(?:crea|creano|crei|genera|generano|generi|fornisc\p{L}+|conferisc\p{L}+|garantisc\p{L}+|dona|donano|aumenta|aumentano|ripristin(?:a|ano)|restituisc\p{L}+|estend(?:e|ono)|produc(?:e|ono)|acceca|accecano|ricaric(?:a|ano)|infligg(?:e|ono)|applica|applicano|rende|rendono|miglior(?:a|ano)|evoca|evocano|vengono|subiscono|può|possono|potrebbe|potrebbero|diffond(?:e|ono)|induc(?:e|ono)|prolung(?:a|ano)|concede|scatena|sprigiona|rilascia|permett(?:e|ono)|ottieni|(?<!è )attiva|consente|riduce|fa|ti cura|cura)(?!\p{L})/iu;
// Migliorare un effetto è sfruttarlo; "Il tuo Innesco applica Bruciatura" parla dell'Innesco che fai già.
const BETTER = /(?:(?<!\p{L})(?:miglior|aument|potenzi|ampli(?!ficazion))\p{L}* [^,.]*|\bpiù danni da |\b(?:applichi|accumuli) più (?:cariche di )?|\btra\p{L}+ beneficio d[^,.]*)$/iu, OWN = /(?:^|\b)(?:il tuo|i tuoi|l'effetto di|gli effetti d\p{L}+|effetti del tuo|l'applicazione di|alla quantità di)(?: \p{L}+)? $/iu;
const SIZE = /\b(?:raggio|durata|area|portata|potenza|effetti) d\p{L}*(?: |')(?:\p{L}+ d\p{L}*(?: |'))?$/iu;
// "Le Tracce ioniche caricano un colpo": la parola è il soggetto, quindi c'è già.
const FIRST = /(?:^|[,;] )(?:(?:i|le|gli|la|il|lo|ai|alle|un|una) |l'|all')?(?:tu[oaei]i? )?$/iu, TAKE = /\braccogl(?!ibil)\p{L}*|\braccolt[aoie]\b/iu;
const GAIN_FIRST = /\b(?:quando|se|ogni volta che|dopo aver)(?: \p{L}+)? $/iu;
// Negli elenchi ("Amplificazione, Radiante o Divoramento") la seconda parola vale come la prima: si guarda quello che c'è prima dell'elenco.
const ANY = MARKED.flatMap(k => [WORDS[k].noun, WORDS[k].part]).filter(Boolean).map(re => re.source.replace(/\(\?<[!=](?:[^()]|\([^()]*\))*\)/g, '')).join('|');
const LIST = new RegExp(`(?<!\\p{L})(?:(?:(?:una|la|un|il|sei|hai|sono|con|o|e) )*(?:${ANY})(?: da vuoto)?(?:, (?:o |e )?| o | e | oppure ))+(?:(?:una|la|un|il|sei|hai|sono|con|da|a) )?$`, 'iu');

function readOne(kind, s, at, word, W) {
  const raw = s.slice(0, at), before = raw.replace(LIST, (m) => m.match(/(?:\b(?:una|la|un|il|sei|hai|sono|con|da|a) )?$/iu)[0]), after = s.slice(at + word.length), deed = (before + word).match(DEED), subject = !!deed && !MAIN.test(before.slice(deed.index).replace(/^[,;:] /, ''));
  const finite = kind === 'verb' && !/(?:are|ere|ire|ando|endo|[ae]nd?ol[oiae]|[aei]rl[oiae]|andoti|arti)$/iu.test(word);
  if (kind === 'verb' && /\bgenerate $/iu.test(before) && /[ae]ndo$/iu.test(word)) return 'sfrutta'; // "aumenta i danni delle esplosioni generate frantumando i cristalli"
  if (finite && !raw && /\bper (?:creare|sbloccare|ottenere|caricare)\b/iu.test(after)) return 'sfrutta'; // "Frantuma i bersagli per creare una lancia"
  if (finite) return /\b(?:quando|mentre|se|ogni volta che)\b[^,]*$/iu.test(before) && !MAIN.test(before) && !/\bti fa\b/i.test(before) && !/ (?:lo|la|li|le) $/.test(before) ? 'sfrutta' : 'genera'; // "Colpire un bersaglio… lo acceca"
  if (kind === 'verb' && /[ae]ndo\p{L}*$/iu.test(word)) return 'genera';
  if (kind === 'verb' && /\bprobabilità [^,.]*\bdi $/iu.test(before)) return 'genera'; // "hanno una probabilità maggiore di curare te e gli alleati"
  if (kind === 'verb') return subject && !/\bper $/iu.test(before) || WHEN.test(before) && !/\b(?:ti fa|per)\b/i.test(before) && !/ndol?[oiae]?$/iu.test(word) && !MAIN.test(before) ? 'sfrutta' : 'genera';
  if (kind === 'group') {
    if (/^\s*includono/.test(after)) return 'cita';
    if (W.type === 'penalità') return subject ? 'sfrutta' : /\b(?:applica|infligge)\p{L}* (?:una |la )?$/iu.test(before) ? 'dubbio' : /^ottieni [^.]*infliggendo |\bcon $|dann|colpit|afflitt|affett|contro|sconfigg|interagisc/iu.test(before) ? 'sfrutta' : 'dubbio';
    if (/\b(?:crea|creano|creare|genera|generano|generare) (?:un )?$/iu.test(before)) return /corrispond/.test(s) ? 'genera' : 'dubbio'; // "casuale": non si sa quale
    return subject || WHEN.test(before) || FIRST.test(before) ? 'sfrutta' : 'dubbio';
  }
  const give = [...before.matchAll(GIVE)].at(-1), taken = /^(?:raccoglibile|oggetto)$/.test(W.type) && TAKE.test(give ? before.slice(give.index) : before), near = give && !taken && !/,(?! e )/.test(before.slice(give.index)) && !ON_TARGET.test(before.slice(give.index)) && !BETTER.test(before.slice(give.index + give[0].length)) && !WHEN.test(before.slice(give.index + give[0].length)); // il verbo che regge la parola
  if (kind === 'adj') return give && !GAIN_FIRST.test(before) ? 'genera' : 'dubbio';
  if (kind === 'part') {
    if (/\b(?:che rendi|res[oiae]) $/iu.test(before)) return 'sfrutta'; // "I guardiani che rendi invisibili ottengono…"
    if (/\b(?:vengono|viene|divent\p{L}+)(?: anche)? $/iu.test(before)) return 'genera';
    return give && /^rend/i.test(give[0]) && near && !WHEN.test(before.slice(give.index)) ? 'genera' : subject || WHEN.test(before) || ON_TARGET.test(before) || /(?:^|[,;] )(?:i|gli|le|un|il) \p{L}+ $/iu.test(before) || /^\s*\p{L}*[^,]{0,40}\b(?:crea|fornisc|dona)/iu.test(after) || /\bpiù danni\b/iu.test(before) ? 'sfrutta' : 'dubbio';
  }
  // nome
  if (/[,;] (?:infliggendo|applicando)(?: anche| loro| gli)* $/iu.test(before)) return 'genera'; // "scaglia esplosivi contro i bersagli, infliggendo loro Scossa"
  if (/\bsfrutt(?:a|ano|are|i) (?:l'|la |il |le |i )?(?:piena )?$/iu.test(before)) return 'sfrutta';
  if (SIZE.test(before)) return 'misura'; // "la durata di", "il raggio di"
  if (/^\s*(?:viene|vengono|è|sono) \p{L}+/iu.test(after) && !WHEN.test(before) && !/^\s*(?:è|sono) attiv/iu.test(after)) return 'cita'; // "Scossa viene applicata più rapidamente": parla della propria
  if (/^ migliorat[ao]\b/iu.test(after) && !before) return 'cita';
  if (subject || OWN.test(before) && !(near && /^applic/i.test(give[0])) || BETTER.test(before) && (!near || /più (?:cariche di |danni da )?$/iu.test(before))) return 'sfrutta';
  if (/\bcolpi di grazia da $|^i benefici [^,]*\($/iu.test(before)) return 'sfrutta';
  if (!near && ON_TARGET.test(before)) return 'sfrutta';
  if (taken) return 'sfrutta';
  if (WHEN.test(before) && !near) return 'sfrutta';
  if (near && GAIN_FIRST.test(before.slice(0, give.index)) && !/\b(?:ti fa|per fare|consent|quando rimbalza)/i.test(before)) return 'sfrutta'; // "Quando ottieni invisibilità", "quando applichi Sospensione"
  if (near && WHEN.test(before.slice(0, give.index)) && !/\b(?:ti fa|per fare|consent|quando rimbalza)/i.test(before)) return MAIN.test(before.slice(before.search(/\b(?:quando|mentre|se|dopo aver|finché|durante|al termine|prima di)\b/i))) || /,/.test(before.slice(before.search(WHEN))) ? 'genera' : 'sfrutta';
  if (near && /^(?:i|gli|le) [^,]*\bche (?:gener|cre|applic|infligg)\p{L}+ $/iu.test(before) && MAIN.test(after)) return 'sfrutta'; // "I colpi di grazia che generano tessutoidi creano un groviglio"
  if (near) return 'genera';
  if (/\bcon $/iu.test(before)) return 'sfrutta';
  if (FIRST.test(before) && /^ (?!alla |agli )\p{L}/u.test(after)) return 'sfrutta';
  return give ? 'genera' : 'dubbio';
}

// Ogni menzione di una parola in una frase: { id, kind, at, end, role }. Le categorie portano ids, tutte le parole che contengono.
const seen = new Map();
function mentions(s) {
  if (seen.has(s)) return seen.get(s);
  const out = [];
  for (const id of MARKED) { const W = WORDS[id];
    for (const kind of ['verb', 'adj', 'part', 'noun']) if (W[kind]) for (const m of s.matchAll(W[kind])) out.push({ id, kind, at: m.index, end: m.index + m[0].length, role: readOne(kind, s, m.index, m[0], W) });
    const g = groupIt(W); if (g) for (const m of s.matchAll(g)) out.push({ id, kind: 'group', at: m.index, end: m.index + m[0].length, role: readOne('group', s, m.index, m[0], W) });
    if (W.field) { const m = s.match(W.field); if (m) out.push({ id, kind: 'noun', at: m.index, end: m.index + m[0].length, role: 'sfrutta', soft: true }); } }
  if (seen.size > 6000) seen.clear();
  seen.set(s, out);
  return out;
}

/** Che cosa dice il testo ufficiale italiano di una parola: [{ ruolo, prova, at, kind }] con ruolo genera, sfrutta o dubbio. */
export function readGame(id, text) {
  const W = WORDS[id], out = [], put = (ruolo, prova, m) => { if (!out.some(o => o.ruolo === ruolo)) out.push({ ruolo, prova, at: m.at, kind: m.kind }); };
  if (!W) return out;
  let size = null;
  for (const s of phrases(text)) for (const m of mentions(s)) if (m.id === id) { if (/^(?:cita|misura)$/.test(m.role)) size ||= [s, m]; else if (m.role) put(m.role, s, m); }
  // Allungare o allargare un effetto che il pezzo non crea da sé è sfruttare quello degli altri.
  if (size && !out.length) put(size[1].role === 'misura' || /^\p{L}+ migliorat/iu.test(size[0]) ? 'sfrutta' : 'dubbio', ...size);
  return out.some(o => o.ruolo !== 'dubbio') ? out.filter(o => o.ruolo !== 'dubbio') : out;
}

let lastLines = [null, []];
/** Le frasi utili di un testo della community, già ripulite: sono le stesse per ogni parola chiave. */
function communityLines(text) {
  if (lastLines[0] === text) return lastLines[1];
  const out = [];
  // I numeri tra parentesi quadre valgono contro i Guardiani. "With Gyro Core Equipped": l'effetto è di quell'altro pezzo, che ha già la sua marcatura.
  let other = false;
  const mine = (text || '').replace(/\((?:Prismatic Only|PvP)[^)]*\)/gi, ' ').split(/^\s*Intrinsic to all [^\n]*subclasses:/im)[0].split(/\n+/).filter(l => { if (/^\s*with [^:]*equipped:/i.test(l)) return other = true, false; if (other && /^\s*•/.test(l)) return false; other = false; return true; }).join('\n');
  const lines = mine.replace(/\[(?!Arc|Solar|Stasis|Void|Strand)[^\]]*\]/g, ' ').split(/(?<=[.!:])\s+|\n+| \| /).map(l => l.trim()).filter(Boolean);
  for (const [i, raw] of lines.entries()) {
    const s = (/:$/.test(raw) && lines[i + 1] ? `${raw} ${lines[i + 1]}` : raw).replace(/\s+/g, ' ').replace(/^(•?\s*)(?:Freezing|Severing|Unraveling|Suppressing) (?:Shot|Burst|Orb)\b/, '$1It').replace(/\bnon-\p{L}+(?:ed|en)\b|\bany elemental orbs?\b|\b(?:arc |solar |void )?elemental orbs?\b|\b(?:restoration|healing grenade) orbs?\b|\bself-blind\b|\bimmune to[^.]*/giu, '').trim();
    if (!s || /\bequivalent of\b|\bnot including\b|originate from this weapon|sourced by|^(?:this|the triggered) ignition|enemy players|^guardians|applied to you|aren't affected|debuff = \d|damage can be increased through|^\(?try it with|\b(?:does|do|will|did) not (?:count|grant|work|stack|drain)\b|\bcannot gain\b|\bprovides no benefits\b|^can be \p{L}+|\bdecreased damage\b|resist against|is not active|isn't active|\bwill lower it\b/iu.test(s)) continue;
    out.push(s);
  }
  return lastLines = [text, out], out;
}
const EN_RE = cached((W) => ({ make: new RegExp(W.en.make.source, 'giu'), any: new RegExp(W.en.make.source + '|' + W.en.use.source, 'iu'), start: new RegExp(`^(?:•\\s*)?(?:\\p{L}+ing or )?(?:${W.en.make.source})`, 'iu') }));
/** Lo stesso sui testi inglesi della community (Clarity, Compendium), che dicono l'effetto misurato in gioco. */
export function readCommunity(id, text) {
  const W = WORDS[id], out = [], put = (ruolo, prova) => { if (!out.some(o => o.ruolo === ruolo)) out.push({ ruolo, prova }); };
  if (!W) return out;
  const E = EN_RE(W);
  for (const s of communityLines(text)) {
    const deed = /^(?:•\s*)?(?:(?:up)?on |when |after |while )?(?:applying|inflicting)\b/i.test(s);
    // "Freezing targets grants…": la frase comincia con quello che fai. "Targets inside are weakened": invece lo applica.
    // Un elenco di inneschi ("Granting the Cure, Radiant… buffs to allies") dice quando parte, non che cosa crea.
    const listed = /^(?:activation triggers?:\s*)?(?:•\s*)?Granting the .*\bto allies\b/i.test(s);
    const starts = listed && (E.any.test(s) || new RegExp(`\\b(?:${{ cura: 'Cure', ristoro: 'Restoration', radiante: 'Radiant' }[id] || '(?!)'})\\b`).test(s)) || ['penalità', 'evento', 'potenziamento'].includes(W.type) && E.start.test(s) && /^(?:•\s*)?\p{L}+ing (?:or \p{L}+ing )?(?:\p{Ll}|\d|Stasis )/u.test(s) || /^(?:enemy )?\p{L}+(?: \p{L}+)? deals? [\d?.]+% increased damage/iu.test(s) && W.en.make.source && E.any.test(s);
    const used = [...s.matchAll(W.en.use)], passive = (m) => W.type === 'penalità' && /\b(?:are|is|get|gets|becomes?|being|be)(?: also| then| instantly| constantly)?(?: \p{L}+ and)? $/iu.test(s.slice(0, m.index)) && !/\b(?:that|who|which|if|when|while|as)\b[^.,]{0,40}$/i.test(s.slice(0, m.index));
    if (used.some(passive)) put('genera', s);
    if (starts) { put('sfrutta', s); continue; }
    if (used.some(m => !passive(m)) || GROUP_EN(W).test(s) && !/\bappl(?:y|ies) an? (?:super-matching )?elemental debuff|applied:|\binherents?\b|receive an elemental/i.test(s)) put('sfrutta', s);
    // "upon applying Scorch", "benefits while Void Overshield is active": quello è il momento, non l'effetto.
    const makes = [...s.matchAll(E.make)].filter(m => !/\b(?:while|when|if|upon)\b/i.test(m[0])), moment = (m) => /(?:\b(?:upon|on|when|after|while)|^melees that)(?: \p{L}+ing or)? $/iu.test(s.slice(0, m.index));
    if (makes.length && makes.every(moment)) { put('sfrutta', s); continue; }
    if (makes.length) put(deed ? 'sfrutta' : 'genera', s);
  }
  return out;
}

/** La marcatura letta dal solo testo italiano, per i pezzi che dal server arrivano senza, come i bonus dei set. */
export const marksIn = (id, text) => { const l = readGame(id, text).filter(r => r.ruolo !== 'dubbio'); return { roles: l.map(r => r.ruolo), ...(l.length ? { proof: Object.fromEntries(l.map(r => [r.ruolo, { text: r.prova, src: 'gioco' }])), when: whenOf(l.map(r => [r.ruolo, needsOf(id, r.prova, text, [], '', r.ruolo)])) } : {}) }; };

// ---------- le condizioni ----------
// Che cosa deve esserci nella build perché quel ruolo esista: una super ad arco, un fucile laser solare, la Granata stordente. Ogni riga è
// { k, el, or, type, names, ids }: k dice che tipo di pezzo; servono tutte. or: altri elementi che vanno bene lo stesso.
// k 'parola': un'altra parola chiave, che qualcosa nella build deve generare (ne basta una di ids). Vale sempre, qualunque sia la parola.
// Quello che si fa giocando (scattare, sconfiggere) non è una riga: dipende da chi gioca.
const EL_IT = [['arco', /ad arco|dell'arco/], ['solare', /solar[ei]/], ['vuoto', /(?:da|del|di) vuoto/], ['stasi', /(?:da|della|di) stasi/], ['telascura', /(?:da|della) telascura/], ['cinetica', /cinetic(?:a|he)\b/]];
const elIn = (t) => EL_IT.find(([, re]) => re.test(t))?.[0] || '';
const X = "(?:ad arco|dell'arco|solar[ei]|(?:da|del|di) vuoto|(?:da|della|di) stasi|(?:da|della) telascura|cinetiche)";

const enumerated = (s) => { const i = s.search(MAIN); return /^(?:I|Gli|Le|L')[^.]*, (?:l'|(?:il|la|i|gli|le) )[^,]* e (?:i |gli |le |l')/u.test(i < 0 ? s : s.slice(0, i)); };
/** Le altre parole chiave da cui dipende il ruolo di id in questa frase: [[ids]], servono tutti i gruppi e in ogni gruppo ne basta una. */
function wordsNeeded(id, s, role, place) {
  const l = mentions(s).filter(m => m.role === 'sfrutta' && !m.soft).sort((a, b) => a.at - b.at || a.end - b.end), sets = [];
  for (const m of l) { const last = sets.at(-1), gap = last ? s.slice(last.end, m.at) : '';
    // "Scossi o accecati", "Amplificazione, sei Radiante o hai Divoramento", "scosso o sconfiggere un bersaglio con Carica di fulmine": una vale l'altra.
    if (last && (m.at < last.end || /^(?: da vuoto)?(?:,| o| e| oppure)(?: (?:o|e|sei|hai|con|una?|la|il|i|gli|da|d[ei]l?|è attiv[ao]))*\s*$/iu.test(gap) || /^,? (?:o |oppure )?\p{L}+(?:are|ere|ire) (?:un[ao]? |i |le )?$/iu.test(gap) || /^,? (?:o|oppure) /iu.test(gap) && !MAIN.test(gap) || /\b(?:o|oppure)\b/iu.test(gap) && !MAIN.test(gap) && !/,/.test(gap))) { last.ids.add(m.id); last.end = Math.max(last.end, m.end); }
    else sets.push({ ids: new Set([m.id]), at: m.at, end: m.end }); }
  // "I colpi di grazia con le abilità solari, l'impatto di Martello di Sol e i bersagli affetti da Bruciatura sconfitti creano…": strade diverse.
  if (enumerated(s)) return [];
  const breaks = sets.some(g => g.ids.has('congelamento') || g.ids.has('cristallo'));
  return sets.filter(g => {
    if (g.ids.has(id) && role !== 'genera') return false;
    // Dopo l'effetto è una condizione solo se la frase lo dice: "quando applichi Sospensione", "ai bersagli affetti da Bruciatura".
    if (g.at > place && !WHEN.test(s.slice(place, g.at)) && !/^\S+(?: solare)? ai (?:bersagli|combattenti) (?:affetti|afflitti|colpiti) d\p{L}+ $/iu.test(s.slice(place, g.at))) return false;
    const from = Math.max(s.lastIndexOf(', ', g.at), s.lastIndexOf('; ', g.at), -1) + 1, head = s.slice(from, g.at), tail = s.slice(g.end).split(/[,;]/)[0], stop = tail.search(MAIN), rest = stop < 0 ? tail : tail.slice(0, stop);
        // "Con le abilità ad arco o sconfiggere i bersagli scossi": l'altra strada non chiede parole chiave.
    const free = (t) => /(?<!p\p{L}*)\b(?:o|oppure)\b(?! (?:prismatic|ad arco|solar|da vuoto|da stasi|da telascura|cinetic))/iu.test(t);
    if (free(head) || free(rest)) return false;
    // Un bersaglio congelato o un cristallo si frantumano con qualunque colpo: non serve un pezzo che lo faccia.
    return !(g.ids.size === 1 && g.ids.has('frantumare') && (breaks || ['congelamento', 'cristallo'].includes(id)));
  }).map(g => [...g.ids]);
}

export function needsOf(id, prova, text = '', names = [], self = '', role = '') {
  const W = WORDS[id], out = [], s = prova, all = text.replace(/[’‘]/g, '\''), put = (n) => { if (!out.some(o => JSON.stringify(o) === JSON.stringify(n))) out.push(n); };
  if (!W || !s) return out;
  // "in base al tipo di danno della super", "dell'elemento corrispondente alla granata equipaggiata": per questa parola conta il suo elemento.
  const near = W.el && W.el !== 'prismatico' && phrases(all).find(p => /corrispond|in base a|determinato d|basato sull'elemento/i.test(p) && /\b(?:super|granata|sottoclasse)\b/i.test(p) && !/in base al numero|in base alla (?:quantità|distanza)/i.test(p)), listed = near && (near === s || !elIn(s.toLowerCase()) || /effett/i.test(near) || /rispettivamente/i.test(s));
  if (listed && !/armi che (?:usano|infliggono)/i.test(near)) put({ k: /tipo di danno corrispondente\b/i.test(near) ? 'danno' : /(?:elemento|corrispond\p{L}*) (?:dell|all)a tua sottoclasse/iu.test(near) ? 'sottoclasse' : /granata/i.test(near) && !/\bsuper\b/i.test(near) ? 'granata' : 'super', el: W.el });
  const own = s.match(/^(?:I|Le|Gli) ([^.]*?) infligg\p{L}+[^.]*dell'elemento corrispondente al proprio/iu); if (own) put({ k: 'arma', el: W.el, type: own[1].toLowerCase().replace(/fucili/, 'fucile') });
  else if (id === 'sfere' && /per le armi che infliggono danni cinetici/i.test(s)) put({ k: 'arma', el: 'cinetica' });
  else if (/raccoglibile elementale con danno corrispondente al proprio/i.test(s) && W.el) put({ k: 'arma', el: W.el });
  // Prima dell'effetto: "Quando equipaggi una super ad arco", "Le tue granate ad arco", "con le armi ad arco".
  const mine = mentions(s).filter(m => m.id === id), first = (role && mine.find(m => m.role === role)) || mine[0], place = first ? first.at : s.length, head = s.slice(0, place).replace(LIST, ''), low = head.toLowerCase();
  const whole = s.toLowerCase(), worn = low.match(/(?:equipaggi|hai|equipaggiata|possiedi|con)[^,]*?\b(super|granata|sottoclasse|abilità|corpo a corpo)\b([^,]*)/) || whole.match(/(?:equipaggi) [^,]*?\b(super|sottoclasse)\b([^,]*)/), tail = low.split(',').findLast(c => new RegExp(X).test(c)) || '', said = tail.match(new RegExp(X))?.[0];
  if (worn && elIn(worn[2]) && !(worn[1] !== 'sottoclasse' && /\bcon /.test(worn[0]) && !/equipaggi|hai |possiedi/.test(worn[0]))) put({ k: worn[1] === 'corpo a corpo' ? 'melee' : worn[1], el: elIn(worn[2]), ...(/prismatic/.test(worn[2]) ? { or: 'prismatico' } : {}) });
  const held = worn && (worn[1] === 'sottoclasse' || !/\bcon /.test(worn[0]) || /equipaggi|hai |possiedi/.test(worn[0])); // "con la tua super solare" lo legge la riga qui sotto
  if (said && !listed && !enumerated(s) && !(held && tail.includes(worn[1]) && worn[0].includes(said)) && !/ o (?:con|contro|i|la|le|sconfigg\p{L}+) | (?:e|o)(?: degli?| dell\S*| di| con)? $/u.test(tail.slice(tail.indexOf(said))) && !new RegExp(W.noun.source, 'iu').test(tail)) { // "con le abilità ad arco o sconfiggere bersagli scossi": è un'alternativa
    const el = elIn(said), by = tail.slice(0, tail.indexOf(said)), last = by.match(/(granat[ae]|corpo a corpo(?: \p{L}+)?|super|abilità|arm[ai]|frecce|proiettili|colpi di grazia|danni|fonti)(?: \p{L}+){0,2} $/u)?.[1] || '';
    const k = /granat/.test(last) ? 'granata' : /corpo/.test(last) ? 'melee' : /super/.test(last) ? 'super' : /abilità/.test(last) ? 'abilità' : /^arm/.test(last) && !/quest/.test(by) ? 'arma' : /colpi di grazia|danni|fonti/.test(last) && !/infligg\p{L}* $|infligg\p{L}* danni/u.test(by) && !/quest'arma/.test(low) ? 'danno' : '';
    const next = tail.slice(tail.indexOf(said) + said.length), also = /^ (?:e|o) cinetic/.test(next) ? 'cinetica' : elIn(next.match(new RegExp(`^ (?:e|o) (${X})`))?.[1] || '');
    // "Con un'arma da telascura o da stasi può infliggere Sospensione o Congelamento": a ognuno la sua.
    const split = also && [el, also].includes(W.el) && mentions(s).some(m => m.role === 'genera' && WORDS[m.id].el !== W.el);
    if (k && !out.some(o => o.k === k && o.el === el)) put(split ? { k, el: W.el } : { k, el, ...(also ? { or: also } : {}) });
  }
  // Dopo l'effetto: "subiscono più danni solari da tutte le fonti", "Le tue abilità ad arco, solari e da vuoto infliggono…".
  if (role === 'sfrutta' && W.type === 'penalità') {
    const more = whole.match(new RegExp(`più danni (${X}) da tutte le fonti`)); if (more) put({ k: 'danno', el: elIn(more[1]) });
    const abil = whole.match(new RegExp(`^le tue abilità ((?:${X}(?:, | e )?)+) infliggono`)); if (abil) { const els = EL_IT.filter(([, re]) => re.test(abil[1])).map(([e]) => e); for (let i = out.length; i--;) if (out[i].k === 'abilità') out.splice(i, 1); put({ k: 'abilità', el: els[0], ...(els.length > 1 ? { or: els.slice(1) } : {}) }); }
  }
  // "Granata stordente: …", "Attivare Trance della tempesta", "con Bastone ad arco": serve proprio quel pezzo.
  const plain = (t) => t.toLowerCase().replace(/granate /g, 'granata ').replace(/saettanti|folgoranti|fulminanti/g, (m) => m.slice(0, -1) + 'e'), H = plain(head), hit = names.filter(n => n !== self && H.includes(plain(n)) && (head.includes(n) || /^Granata/.test(n)) && !(names.includes(self) && new RegExp(`il tuo ${n.replace(/[^\p{L} ]/gu, '.')}`, 'u').test(head)) && !new RegExp(`granat[ae] (?:e|o) ${n.replace(/[^\p{L} ]/gu, '.')}`, 'u').test(head) && !new RegExp(`(?:evoc|cre)\\p{L}+ (?:una |il |la )?${n.toLowerCase().replace(/[^\p{L} ]/gu, '.')}`, 'iu').test(head));
  const best = hit.filter(n => !hit.some(o => o !== n && plain(o).includes(plain(n)))); if (best.length) { if (best.some(n => elIn(n.toLowerCase()))) out.length = 0; put({ k: 'pezzo', names: best }); }
  if (/(?:i |gli )?(?:guardiani|avversari)\b/i.test(s.slice(place, place + 40)) && !/sconfigg|(?:e|o) (?:i )?guardiani/i.test(s) || /rallentano? (?:i |gli )(?:guardiani|avversari)/i.test(s) && id === 'rallentamento') put({ k: 'pvp' });
  if (/\barc super\b/i.test(s) && W.el === 'arco') put({ k: 'super', el: 'arco' });
  for (const ids of wordsNeeded(id, s, role, place)) put({ k: 'parola', ids });
  // Si frantuma solo quello che è già congelato o un cristallo: deve metterlo qualcosa nella build. "Infliggere Frantumazione" invece colpisce chiunque.
  if (id === 'frantumare' && role === 'genera' && !/infligg\p{L}* (?:loro )?frantumazione/iu.test(s) && !out.some(n => n.k === 'parola' && n.ids.some(i => i === 'congelamento' || i === 'cristallo'))) put({ k: 'parola', ids: ['congelamento', 'cristallo'] });
  const only = s.match(/\b(Arc|Solar|Void|Stasis|Strand) Subclass Exclusive\b/i); if (only) put({ k: 'sottoclasse', el: { arc: 'arco', solar: 'solare', void: 'vuoto', stasis: 'stasi', strand: 'telascura' }[only[1].toLowerCase()] });
  return out;
}
const whenOf = (l) => { const o = Object.fromEntries(l.filter(([, n]) => n.length)); return Object.keys(o).length ? o : undefined; };
const EL_SAY = { arco: 'ad arco', solare: 'solare', vuoto: 'da vuoto', stasi: 'da stasi', telascura: 'da telascura', cinetica: 'cinetica' };
/** Il nome di ogni parola, com'è scritto nel gioco. */
export const NAMES = { accecamento: 'Accecamento', scossa: 'Scossa', rallentamento: 'Rallentamento', innesco: 'Innesco solare', amplificazione: 'Amplificazione', 'traccia-ionica': 'Traccia ionica', 'carica-fulmine': 'Carica di fulmine', bruciatura: 'Bruciatura', radiante: 'Radiante', ristoro: 'Ristoro', cura: 'Cura', pirospirito: 'Pirospirito', 'macchia-solare': 'Macchia solare', volatile: 'Volatilità', indebolimento: 'Indebolimento', soppressione: 'Soppressione', invisibilita: 'Invisibilità', divoramento: 'Divoramento', breccia: 'Breccia da vuoto', 'protezione-aggiuntiva': 'Protezione aggiuntiva', congelamento: 'Congelamento', frantumare: 'Frantumazione', cristallo: 'Cristallo di stasi', 'armatura-gelo': 'Armatura di gelo', sbrogliamento: 'Sbrogliamento', sospensione: 'Sospensione', recisione: 'Recisione', tessutoide: 'Tessutoidi', 'maglia-intessuta': 'Maglia intessuta', sfere: 'Sfere di Potere', trascendenza: 'Trascendenza' };
const or = (l) => l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} o ${l.at(-1)}`, same = (a, b) => a.length === b.length && a.every(x => b.includes(x));
const sayWords = (ids) => { if (same(ids, idsOf('penalità'))) return 'una penalità elementale'; const els = [...new Set(ids.map(i => WORDS[i].el))]; return ids.length > 1 && ids.every(i => WORDS[i].type === 'penalità') && same(ids, els.flatMap(e => idsOf('penalità', e))) ? `una penalità ${or(els.map(e => EL_SAY[e]))}` : or(ids.map(i => NAMES[i])); };
/** Una condizione detta a parole. */
export const sayNeed = (n) => n.k === 'parola' ? `qualcosa che generi ${sayWords(n.ids)}` : n.k === 'pvp' ? 'solo contro i Guardiani' : n.k === 'pezzo' ? n.names.join(' o ') : n.k === 'sottoclasse' ? `sottoclasse ${n.el === 'arco' ? 'dell\'arco' : n.el === 'prismatico' ? 'prismatica' : EL_SAY[n.el]}${n.or ? ' o prismatica' : ''}` : n.k === 'danno' ? `qualcosa che infligga danni ${or([n.el, ...[n.or || []].flat()].map(e => ({ solare: 'solari', cinetica: 'cinetici' })[e] || EL_SAY[e]))}` : `${{ melee: 'corpo a corpo', arma: n.type || 'arma' }[n.k] || n.k} ${or([n.el, ...[n.or || []].flat()].map(e => EL_SAY[e]))}`;

/** La condizione da scrivere accanto a un ruolo: prima quello che la build deve avere ("solo con Pistola d'oro"), poi il momento in cui succede. */
export const sayWhen = (serve, condizione) => { const c = condizione || '', n = (serve || []).map(sayNeed).join(' e '); return !n ? c : /^solo contro/.test(n) && c.startsWith(n) ? c : `solo con ${c.startsWith(n) ? c : n}`; };
/** I ruoli di una parola con la loro condizione, insieme quando è la stessa: [{ roles, when }]. */
export const rolesWhen = (k) => { const out = []; for (const r of [...(k.roles || [])].sort()) { const when = k.cond?.[r] || '', o = out.find(x => x.when === when); if (o) o.roles.push(r); else out.push({ roles: [r], when }); } return out; };

const ABIL = ['super', 'granata', 'melee', 'classe'], makes = (kws, ids) => (kws || []).some(k => ids.includes(k.id) && k.roles.includes('genera'));
/** Un pezzo soddisfa una condizione? p: { kind, el, type, name, kws }; la sottoclasse è { kind: 'sotto', els, prism }: se ha un solo elemento, super e abilità sono di quello. */
function fills(p, n) {
  if (n.k === 'parola') return makes(p.kws, n.ids);
  const el = (p.el || p.element || '').toLowerCase(), sub = p.kind === 'sotto', els = [n.el, ...[n.or || []].flat()];
  if (sub) return n.k === 'sottoclasse' ? !p.prism && p.els.includes(n.el) || (!!n.or || n.el === 'prismatico') && p.prism : !p.prism && els.some(e => p.els.includes(e)) && [...ABIL, 'abilità', 'danno'].includes(n.k);
  if (n.k === 'pezzo') return n.names.some(x => x.toLowerCase() === (p.name || '').toLowerCase() || (p.name || '').toLowerCase().startsWith(`${x.toLowerCase()} - `)); // "Pistola d'oro - Tiratore" è la Pistola d'oro
  if (!els.includes(el)) return false;
  return n.k === 'arma' ? p.kind === 'arma' && (!n.type || (p.type || '').toLowerCase().includes(n.type)) : n.k === 'abilità' ? ABIL.includes(p.kind) : n.k === 'danno' ? [...ABIL, 'arma'].includes(p.kind) : p.kind === n.k;
}
// self: vale solo per l'arma che ha quel perk ("con un'arma solare dà Ristoro"), non per un'altra arma della build.
const met = (p, n, scene) => fills(p, n) || !(n.self && p.kind === 'arma') && scene.some(o => fills(o, n));
// Le parole che questi pezzi generano davvero. Chi genera può avere a sua volta una condizione: si riparte finché non si aggiunge più niente.
function grow(made, pieces, scene) {
  for (let more = true; more;) { more = false;
    for (const p of pieces) for (const k of p.full || p.kws || []) if (k.roles.includes('genera') && !made.has(k.id) && (k.when?.genera || []).every(n => n.k === 'parola' ? n.ids.some(i => made.has(i)) : met(p, n, scene))) { made.add(k.id); more = true; } }
  return made;
}
const madeBy = new WeakMap();
/** Tiene solo i ruoli la cui condizione è soddisfatta dalla scena (i pezzi della build). wait: quelli che aspettano ancora qualcosa. */
export function hold(p, scene = []) {
  const full = p.full || p.kws || [], wait = [];
  if (!full.some(k => k.when)) return p;
  if (!madeBy.has(scene)) madeBy.set(scene, grow(new Set(), scene, scene));
  p.full = full;
  const made = grow(new Set(madeBy.get(scene)), [p], scene);
  p.kws = full.map(k => { if (!k.when) return k; const roles = k.roles.filter(r => { const need = (k.when[r] || []).filter(n => n.k === 'parola' ? !n.ids.some(i => made.has(i)) : !met(p, n, scene)); if (need.length) wait.push({ id: k.id, label: k.label, role: r, need }); return !need.length; }); return { ...k, roles }; });
  p.wait = wait;
  return p;
}
const KINDS = [['super', /^(?:super|abilità super)/i], ['granata', /^granata/i], ['melee', /^corpo a corpo/i], ['classe', /^abilità di classe/i], ['natura', /^natura/i], ['frammento', /^frammento/i]];
/** La scena da un elenco di pezzi qualunque: { name, type, element, kws }. Che tipo di pezzo è lo dice il suo tipo in italiano; kws serve alle condizioni su altre parole chiave. */
export const sceneOf = (list, sub = null) => { const els = new Set(list.map(p => /^(?:granata|corpo a corpo|natura|frammento)/i.test(p.type || '') && elIn(p.type.toLowerCase())).filter(Boolean)), lone = els.size === 1 ? [...els][0] : ''; return [...list.map(p => { // "Super abilità": l'elemento è quello del resto della sottoclasse
 const kind = KINDS.find(([, re]) => re.test(p.type || ''))?.[0], kws = p.full || p.kws || []; return kind ? { kind, name: p.name, el: elIn((p.type || '').toLowerCase()) || lone, kws } : { kind: p.kind || (p.element ? 'arma' : ''), name: p.name, type: p.type, element: p.element, kws }; }), ...(sub ? [{ kind: 'sotto', els: sub.elements, prism: sub.prism }] : [])]; };
/** Le parole chiave di più perk della stessa arma in un elenco solo. Una condizione resta solo se ce l'hanno tutti. */
export function mergeKws(list) {
  const by = new Map();
  for (const k of list) { const o = by.get(k.id); if (!o) { by.set(k.id, { ...k, roles: [...k.roles] }); continue; }
    const when = {}; for (const r of new Set([...o.roles, ...k.roles])) { const a = o.roles.includes(r), b = k.roles.includes(r), w = a && b ? (o.when?.[r] && k.when?.[r]) : a ? o.when?.[r] : k.when?.[r]; if (w) when[r] = w; }
    Object.assign(o, { roles: [...new Set([...o.roles, ...k.roles])], ...(o.proof || k.proof ? { proof: { ...k.proof, ...o.proof } } : {}) }); if (Object.keys(when).length) o.when = when; else delete o.when; }
  return [...by.values()];
}
/** Il ruolo di p, contando anche quello che l'altro pezzo sbloccherebbe. */
export const plays = (p, id, role, other) => p.kws.some(k => k.id === id && k.roles.includes(role)) || !!other && !!p.wait?.some(w => w.id === id && w.role === role && w.need.every(n => !n.self && fills(other, n)));
/** Tutte le parole chiave lette da un testo del gioco, per i pezzi che dal server arrivano senza: mod, bonus dei set. */
export const kwsIn = (text) => MARKED.map(id => ({ id, label: NAMES[id], marked: true, ...marksIn(id, text || '') })).filter(k => k.roles.length);
export const sideOf = (id) => ({ penalità: 'nemico', evento: 'nemico', potenziamento: 'te' })[WORDS[id]?.type] || 'campo';
