// I giri di una build: che cosa fa partire un effetto e che cosa restituisce. "I colpi di grazia corpo a corpo forniscono energia
// delle granate" è un flusso corpo a corpo → granata; se un altro pezzo fa granata → corpo a corpo, i due si alimentano a vicenda.
// Si legge dai testi ufficiali italiani, frase per frase; quello che non si riconosce non produce niente. Si prova anche con Node.

// Le abilità, con il posto della loro statistica (armi, salute, classe, granata, super, corpo a corpo).
export const ABILITY = {
  melee: { stat: 5, the: 'il corpo a corpo', by: 'con il corpo a corpo', short: 'corpo a corpo' },
  grenade: { stat: 3, the: 'la granata', by: 'con le granate', short: 'granata' },
  class: { stat: 2, the: 'l\'abilità di classe', by: 'con l\'abilità di classe', short: 'abilità di classe' },
  super: { stat: 4, the: 'la super', by: 'con la super', short: 'super' },
};
const SOURCE = { orb: 'raccogliendo sfere di Potere', precise: 'con i colpi precisi', finisher: 'con le mosse finali', hurt: 'quando subisci danni', champion: 'stordendo un campione', weapon: 'con le armi', sprint: 'scattando' };
const TO = { melee: 'al corpo a corpo', grenade: 'alla granata', class: 'all\'abilità di classe', super: 'alla super' };
const GIFT = { reload: 'ricarica le armi', weaponDamage: 'aumenta i danni delle armi', abilityDamage: 'aumenta i danni delle abilità', orbs: 'crea sfere di Potere', heal: 'ti cura', resist: 'ti rende più resistente' };

const NAMES = [['melee', /corpo a corpo/], ['grenade', /granat[ae](?! a )/], ['class', /abilità di classe|barricat[ae]|schivat[ae]|\bfonte\b/], ['super', /\bsuper\b/]];
const LIST = '(?:[^.;:]{0,60}?)';
const BACK = [
  new RegExp(`(?:energia|carburante)(?: bonus| aggiuntiva)?(?: (?:del|dell[aeo]|dell'|per|alla|al|a|di))${LIST}(?=$|[.,;:]| quando| dopo| ogni| se | mentre| a seconda| infligg| colpend| uccid| sconfigg| per ogni| con )`),
  /(?:riduc\w+|diminuisc\w+) (?:[^.,;]{0,25})?(?:il )?(?:tempo di )?recupero (?:(?!ogni|quando|se |dopo|con )[^\s.,;]+ ?){1,6}/,
  /(?:ripristin\w+|ricaric\w+|rigener\w+|rimborsa\w*|restituisc\w+) (?:[^.,;]{0,30})?(?:granat[ae]|corpo a corpo|abilità di classe|barricata|schivata|la tua super|della super|le tue abilità|delle abilità)/,
  /(?:rigenerazione|velocità di ricarica|ricarica)(?: \p{L}+){0,2} (?:dell'energia )?(?:di|del|dell[ae]|delle tue|dei) [^.,;]{0,45}/u,
  /(?:granat[ae]|corpo a corpo|abilità(?: di classe)?|barricata|schivata) (?:equipaggiat[ae] )?si ricaric\p{L}+[^.,;]{0,30}/u,
];
const MORE = /^(?:(?:,| e| o)+ (?:(?:del|della|delle|dei|di|la|le|il) |dell'|l')?(?:tu[aeo] |abilità )?(?:granat[ae]|corpo a corpo|abilità di classe|super|schivata|barricata))+/;
const NOT_BACK = /ricarica (?:delle armi|dell'arma|del caricatore|l'arma|dei lancia|dei fucil)|velocità di ricarica (?:delle armi|dell'arma)/;
const ANY = /tutte le (?:tue )?abilità|energia (?:aggiuntiva )?(?:dell[ae]|delle tue|alla tua|alle|per la tua) abilità(?! di classe)|le tue abilità|abilità meno carica|ricarica dell[ae] (?:tue )?abilità(?! di classe)/;
const GIFTS = [
  ['reload', /ricarica\w* (?:istantaneamente |automaticamente |parzialmente )*(?:l'arma|le (?:tue )?armi|tutte le tue armi)/], ['orbs', /(?:gener\w+|crea\w*) (?:un[ao]? |delle )?sfer[ae] di potere/],
  ['weaponDamage', /(?:bonus|aument\p{L}+|più|incremento)[^.,;]{0,30}dann[oi] (?:con le |alle |delle |dell[ae] tue )armi|(?:le tue )?armi[^.,;]{0,40}(?:più danni|danni (?:bonus|aggiuntivi|aumentati))/u],
  ['abilityDamage', /(?:bonus|aument\p{L}+|più)[^.,;]{0,30}dann[oi] (?:con (?:le |il )?|dell[ae] |del |di )?(?:granat[ae]|corpo a corpo|abilità)/u],
  ['heal', /\bti cura(?:no)?\b|fornisc\w+ salute|ripristin\w+ [^.,;]{0,15}salute|rigenera\w* [^.,;]{0,15}salute/], ['resist', /resistenza ai danni|resistente ai danni/],
];
const CAUSE = [
  ['orb', /(?:raccogli\p{L}*|raccolta)[^.,;]{0,25}sfer[ae]/u], ['finisher', /moss[ae] final[ei]/], ['champion', /stord\p{L}+ [^.,;]{0,15}campion/u], ['hurt', /(?<!(?:riduc|resist|meno)[^.]*)sub(?:ire|ito|isci|isce) [^.,;]{0,12}danni|gravemente ferit|ferite gravi/],
  ['precise', /(?:colpi|uccisioni|colpo)[^.,;]{0,14} precis[io]/], ['sprint', /mentre scatti|\bscattando\b/], ['weapon', /\b(?:arm[ai]|fucil[ei]|mitragliatric[ei]|pistol[ae]|spad[ae]|arc(?:o|hi) da|lanci[ae]|falcion[ei]|lanciarazzi|lanciagranate)\b/],
];

/** I flussi di un testo: [{ from, to, gift }]. from: abilità o altra causa; to: abilità che torna prima, oppure gift: un altro vantaggio. */
const SEEN = new Map(); // gli stessi testi si rileggono a ogni voto
export function flowsOf(text = '') { if (!SEEN.has(text)) SEEN.set(text, read(text)); return SEEN.get(text); }
function read(text) {
  const out = new Map(), put = (from, to, gift) => { out.set(`${from}>${to || gift}`, { from, to, gift }); };
  let last = [];
  for (const raw of text.split(/(?<=[.!?])\s+|\n+/)) {
    const s = raw.toLowerCase().replace(/\[[^\]]*\]\s?/g, '').replace(/[’‘]/g, '\'')
      // Condizioni che nominano un'abilità senza usarla: "con una super da vuoto equipaggiata", "un danno corrispondente a quello della granata".
      .replace(/(?:quando|mentre|finché) (?:hai|usi) una super [^,]*equipaggiata,?/g, '').replace(/(?:mentre|quando|se) (?:è|hai) equipaggiata una super(?: da \p{L}+| ad arco| solare)*/gu, '').replace(/(?:corrispond\p{L}*|quello)[^.,;]{0,25}(?:super|granat[ae])(?: equipaggiat[ae])?/gu, '')
      .replace(/(?:se|quando|mentre|finché) [^,.]*energia [^,.]*(?:al massimo|piena),?/g, '').trim();
    if (!s || /ritard|disturb/.test(s)) continue; // quello che succede ai nemici
    let rest = s; const to = new Set(), gifts = [];
    for (const re of BACK) for (let m; (m = re.exec(rest)) && !NOT_BACK.test(m[0]);) {
      // "rigenerazione delle granate, del corpo a corpo e dell'abilità di classe": l'elenco continua oltre la virgola.
      const hit = m[0] + (rest.slice(m.index + m[0].length).match(MORE)?.[0] || ''), got = NAMES.filter(([, n]) => n.test(hit)).map(([k]) => k);
      if (ANY.test(hit)) ['melee', 'grenade', 'class'].forEach(k => to.add(k)); else if (!got.length) break;
      got.forEach(k => to.add(k)); rest = rest.replace(hit, ' ¤ ');
    }
    for (const [k, re] of GIFTS) if (re.test(rest)) { gifts.push(k); rest = rest.replace(re, ' ¤ '); }
    if (!to.size && !gifts.length) { last = causes(s); continue; }
    let from = causes(rest);
    if (!from.length && /^(?:inoltre|questo|l'effetto|il beneficio|raccoglierl|al massimo|al numero)/.test(s)) from = last; // la frase continua quella prima
    for (const f of from) { for (const t of to) put(f, t); for (const g of gifts) put(f, null, g); }
    last = from.length ? from : last;
  }
  return [...out.values()];
}
function causes(s) {
  const out = NAMES.filter(([, re]) => re.test(s)).map(([k]) => k);
  for (const [k, re] of CAUSE) if (re.test(s) && !(k === 'weapon' && (out.length || /armatura/.test(s)))) out.push(k);
  if (!out.length && /colpi di grazia|sconfigg|uccision/.test(s)) out.push('kill');
  return out;
}

const cap = (t) => t[0].toUpperCase() + t.slice(1);
const how = (f) => ABILITY[f]?.by || SOURCE[f] || 'sconfiggendo nemici';
const says = (f) => f.to ? `${how(f.from)} torna prima ${ABILITY[f.to].the}` : `${how(f.from)} ${GIFT[f.gift]}`;
/** Che cosa si fa di continuo in questa missione: un flusso che parte da lì lavora sempre. */
const OFTEN = { p: ['melee'], g: ['grenade'] };

/**
 * Quanto un pezzo entra nei giri della build. flows: i suoi; others: [{ name, flows }]; targets: obiettivi delle statistiche.
 * Il motivo nomina sempre i due pezzi e la direzione, così si capisce che cosa succede in gioco.
 */
export function rateFlows(flows = [], { others = [], use = '', targets = [] } = {}) {
  let score = 0; const why = [], done = new Set();
  const say = (pts, text, key, tone = 'si') => { if (done.has(key)) return; done.add(key); score += pts; why.push([tone, text, pts]); };
  others = others.filter(o => o.name !== 'Trascendenza'); // c'è in ogni build prismatica: non lega niente
  const find = (test) => others.find(o => o.flows?.some(test));
  // Che cosa ci guadagna l'altro pezzo quando usi quell'abilità.
  const gain = (o, from) => { const x = o.flows.find(y => y.from === from && y.to !== from) || o.flows.find(y => y.from === from); return x.gift ? GIFT[x.gift] : `ridà energia ${TO[x.to]}`; };
  for (const f of flows) {
    if (use === 'd' && ['kill', 'finisher'].includes(f.from)) continue; // nella fase danni non si sconfigge quasi mai nessuno
    const twin = others.filter(o => o.flows?.some(x => x.from === f.from && x.to === f.to && x.gift === f.gift));
    if (twin.length) { say(twin.length > 1 ? -7 : -3, `Fa la stessa cosa di ${twin[0].name}: ${says(f)}`, 'twin', twin.length > 1 ? 'no' : 'info'); continue; }
    if (f.from === f.to) { say(OFTEN[use]?.includes(f.to) ? 8 : 4, `${cap(ABILITY[f.to].the)} si ricarica da sé quando va a segno`, `me${f.to}`); continue; }
    const back = f.to && ABILITY[f.from] && find(x => x.from === f.to && x.to === f.from);
    if (back) { say(13, `Chiude un giro con ${back.name}: ${ABILITY[f.from].the} ricarica ${ABILITY[f.to].the}, e viceversa`, 'loop'); continue; }
    const next = f.to && find(x => x.from === f.to), prev = ABILITY[f.from] && find(x => x.to === f.from), orbs = f.from === 'orb' && find(x => x.gift === 'orbs'), feeds = f.gift === 'orbs' && find(x => x.from === 'orb');
    if (next) say(7, `${cap(says(f))}: quando la usi, ${next.name} ${gain(next, f.to)}`.replace(/(il corpo a corpo: quando )la/, '$1lo'), `n${f.to}`);
    else if (feeds) say(6, `${cap(says(f))}, e con quelle ${feeds.name} ${gain(feeds, 'orb')}`, 'feeds');
    else if (prev) say(6, `${cap(says(f))}: ${prev.name} ti fa usare più spesso ${ABILITY[f.from].the}`, `p${f.from}`);
    else if (orbs) say(5, `${cap(says(f))}: le sfere arrivano da ${orbs.name}`, 'orbs');
    else if (OFTEN[use]?.includes(f.to)) say(6, `${cap(says(f))}: è l'abilità su cui gira la build`, `u${f.to}`);
    else if (OFTEN[use]?.includes(f.from)) say(5, `${cap(says(f))}, e quello lo fai di continuo`, `o${f.from}`);
    else if (f.to) say(2, cap(says(f)), `t${f.from}${f.to}`, 'info');
    const goal = f.to && targets[ABILITY[f.to].stat];
    if (goal >= 100) say(2, `Con la statistica ${f.to === 'class' ? 'Classe' : cap(ABILITY[f.to].short)} a ${goal} torna ancora prima`, `s${f.to}`);
  }
  // Un pezzo con dieci flussi non vale dieci volte: contano i due legami migliori, e i difetti.
  const best = why.filter(w => w[2] > 0).sort((a, b) => b[2] - a[2]), bad = why.filter(w => w[2] <= 0);
  score = best.slice(0, 2).reduce((a, w) => a + w[2], 0) + Math.min(0, ...bad.map(w => w[2]));
  return { score, why: [...best, ...bad].map(([t, x]) => [t, x]) };
}

/** Lo stesso motivo su ogni riga non aiuta a scegliere: per primo si mostra quello che distingue il pezzo dagli altri della lista. */
export function distinct(lists) {
  const n = new Map(); for (const l of lists) for (const x of new Set(l.map(w => w[1]))) n.set(x, (n.get(x) || 0) + 1);
  const common = (w) => lists.length > 2 && n.get(w[1]) > Math.max(1, lists.length / 3) ? 1 : 0;
  return lists.map(l => [...l].sort((a, b) => common(a) - common(b)));
}
