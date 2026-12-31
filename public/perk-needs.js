// Legge il testo di un perk frase per frase e dice se questa build può attivarlo. "Con Maglia intessuta, i tuoi corpo a corpo si
// ricaricano più in fretta" nomina il corpo a corpo, ma senza telascura non fa niente: prima viene la condizione, poi l'effetto.
// È un'euristica sui testi ufficiali italiani: nel dubbio lascia passare. Niente pagina qui dentro: si prova anche con Node.

import { MARKED, marksIn, hold, sceneOf, typeOf } from './keyword-marks.js';

// Effetti legati a un elemento. ben: beneficio che hai tu; pen: penalità sul bersaglio; obj: qualcosa che si crea a terra.
const TIES = [
  ['arco', 'pen', 'scossa', 'Scossa', /\bscoss[aei]\b/g], ['arco', 'pen', 'accecamento', 'Accecamento', /\baccec\p{L}*/gu], ['arco', 'ben', 'amplificazione', 'Amplificazione', /\bamplificazion\p{L}*|\bamplificat[oi]\b/gu],
  ['arco', 'obj', 'traccia-ionica', 'tracce ioniche', /\btracc(?:ia|e) ionic\p{L}*/gu], ['arco', 'ben', 'carica-fulmine', 'Carica di fulmine', /\bcaric(?:a|he) di fulmin\p{L}*/gu],
  ['solare', 'pen', 'bruciatura', 'Bruciatura', /\bbruciatur\p{L}*/gu], ['solare', 'pen', 'innesco', 'Innesco solare', /\binnesc(?:o|hi)\b/g], ['solare', 'ben', 'radiante', 'Radiante', /\bradian(?:te|ti|za)\b/g],
  ['solare', 'ben', 'ristoro', 'Ristoro', /\bristoro\b/g], ['solare', 'obj', 'pirospirito', 'pirospiriti', /\bpirospirit\p{L}*/gu], ['solare', 'obj', 'macchia-solare', 'macchie solari', /\bmacchi[ae] solar\p{L}*/gu],
  ['vuoto', 'pen', 'volatile', 'Volatile', /\bvolatil\p{L}*/gu], ['vuoto', 'pen', 'indebolimento', 'Indebolimento', /\bindebol\p{L}*/gu], ['vuoto', 'pen', 'soppressione', 'Soppressione', /\bsoppress\p{L}*/gu],
  ['vuoto', 'ben', 'invisibilita', 'Invisibilità', /\binvisibil\p{L}*/gu], ['vuoto', 'ben', 'divoramento', 'Divoramento', /\bdivorament\p{L}*/gu], ['vuoto', 'obj', 'breccia', 'brecce da vuoto', /\bbrecc(?:ia|e) da vuoto/g],
  ['vuoto', 'ben', 'protezione-aggiuntiva', 'Protezione aggiuntiva', /\bprotezione aggiuntiva/g],
  ['stasi', 'pen', 'rallentamento', 'Rallentamento', /\brallent\p{L}*/gu], ['stasi', 'pen', 'congelamento', 'Congelamento', /\bcongel\p{L}*/gu], ['stasi', 'obj', 'cristallo', 'cristalli di stasi', /\bcristall[oi] di stasi/g],
  ['stasi', 'ben', 'armatura-gelo', 'Armatura di gelo', /\barmatura di gelo/g],
  ['telascura', 'pen', 'sbrogliamento', 'Sbrogliamento', /\bsbrogl\p{L}*/gu], ['telascura', 'pen', 'sospensione', 'Sospensione', /\bsospensi\p{L}*|\bsospes[io]\b/gu], ['telascura', 'pen', 'recisione', 'Recisione', /\brecis\p{L}*/gu],
  ['telascura', 'obj', 'tessutoide', 'tessutoidi', /\btessutoid\p{L}*/gu], ['telascura', 'ben', 'maglia-intessuta', 'Maglia intessuta', /\bmaglia intessut\p{L}*/gu], ['telascura', 'obj', 'groviglio', 'grovigli', /\bgrovigl\p{L}*/gu],
];
/** Le penalità sul bersaglio (Innesco solare è un evento, non una penalità): { id parola chiave: nome }. */
export const PENALTIES = Object.fromEntries(TIES.filter(t => t[1] === 'pen' && typeOf(t[2]) === 'penalità').map(t => [t[2], t[3]]));
/** Come ogni effetto viene nominato nei testi: { id: espressione }. */
export const MENTIONS = Object.fromEntries(TIES.map(([, , id, , re]) => [id, new RegExp(re.source, 'u')]));
const ELEMENT = /\b(?:ad arco|dell'arco|solar[ei]|(?:da|del|di) vuoto|(?:da|della|di) stasi|(?:da|della) telascura)\b/g;
const NAME = [['arco', /arco/], ['solare', /solar/], ['vuoto', /vuoto/], ['stasi', /stasi/], ['telascura', /telascura/]];
const WITH = { arco: 'ad arco', solare: 'solare', vuoto: 'da vuoto', stasi: 'da stasi', telascura: 'da telascura' };
// Di che cosa si dice l'elemento: vale il nome più vicino prima di lui. Quelli senza gruppo sono cose che il perk crea.
const NOUNS = [['subclass', /sottoclass\p{L}*/gu], ['super', /\bsuper\b/g], ['grenade', /\bgranat[ae]/g], ['melee', /corpo a corpo/g], ['ability', /\babilità/g], ['weapon', /\barm[ai]\b|\bfucil[ei]\b|\blanciagranate\b/g],
  ['pen', /\bpenalità/g], ['ben', /\bbenefici\p{L}*|\bpotenziament\p{L}*/gu], ['damage', /\bdann[oi]\b|\bcolp[oi]\b|\bfont[ei] (?=ad |da |di |del)/g],
  ['', /\bbrecc\p{L}*|\bprotezion\p{L}*|\bcristall\p{L}*|\bframment\p{L}*|\bnucleo\b|\bsfer[ae]\b|\bscaric\p{L}*|\bproiettil[ei]\b|\besplosion[ei]\b|\bpioggia\b|\bond[ae]\b|\bondat[ae]\b|\bfulmin[ei]\b|\braccoglibil[ei]\b|\bmacchi[ae]\b|\benergia\b/gu]];
const GIVE = /\b(?:infligg(?:e|ono)|produc(?:e|ono)|applica(?:no)?|rend(?:e|ono)|conferisc(?:e|ono)|fornisc(?:e|ono)|garantisce|crea(?:no)?|genera(?:no)?|ottieni|ottengono|rilascia(?:no)?|evoca(?:no)?|attiva(?:no)?|libera(?:no)?|diventa(?:no)?|scatena(?:no)?|sprigiona(?:no)?|crei|infliggi|applichi|rendendo|diventando|fornendo(?:ti|vi)?|circondat[aeio] da|creando|applicando|infliggendo|conferendo(?:ti|vi)?|sprigionando|scatenando|ottenete|ottenendo|diventate|diventi)\b|\b(?:può|possono|potrebbe|potrebbero|per) \p{L}+(?:are|ere|ire|rre)(?!\p{L})/u;
const VERB = /(?:isce|iscono|ano|ono|ando|endo|[ae]nt[ei])$|^(?:acceca|congela|rallenta|sospende|brucia|recide)$/, WHEN = /\b(?:quando|mentre|se|ogni volta che|finché|dopo aver|durante|con|contro|ai|agli|alle|alla|al|dai|dagli|bersagli\p{L}*|combattent\p{L}*)\b/u, TRIGGER = /\b(?:quando|mentre|se|ogni volta che|finché|dopo aver)\b[^,]*$/;
// "mentre hai Amplificazione forniscono Carica di fulmine": la condizione è finita, da qui in poi è l'effetto.
const THEN = /\b(?:fornisc|conferisc|garantisc|gener|cre|infligg|rilasci|sprigion|evoc)(?:e|a|ono|ano)\b/;

// La cosa nominata a questo punto della frase la dà il perk, o la chiede?
const gives = (s, at, word) => { const before = s.slice(0, at); if (/proiettili $/.test(before)) return true; const when = before.match(TRIGGER)?.[0]; if (when && !THEN.test(when)) return false; return VERB.test(word) || GIVE.test(before.split(WHEN).pop()); };

/** Quello che una frase chiede: { gruppo: [{ el, id, label }] }. Dentro un gruppo ne basta uno; i gruppi servono tutti. */
function asks(s) {
  const out = {}, put = (g, x) => { (out[g] ||= []).push(x); };
  if (/allineat|corrispond|dello stesso elemento/.test(s)) return out; // si adatta a quello che usi
  for (const [el, g, id, label, re] of TIES) for (const m of s.matchAll(re)) if (!/[aei]rti$/.test(m[0]) && !gives(s, m.index, m[0])) put(g, { el, id, label });
  for (const m of s.matchAll(ELEMENT)) {
    const el = NAME.find(([, re]) => re.test(m[0]))[0], before = s.slice(0, m.index);
    const near = NOUNS.map(([g, re]) => [g, [...before.matchAll(re)].at(-1)?.index ?? -1]).sort((a, b) => b[1] - a[1])[0];
    if (near[1] >= 0 && near[0]) put(near[0], { el, label: { pen: `una penalità ${WITH[el]}`, ben: `un beneficio ${WITH[el]}` }[near[0]] });
  }
  if (/\btrascendenza\b/.test(s)) put('subclass', { el: 'prismatico', label: 'prismatica' });
  if (/sfer[ae] di potere o /.test(s)) delete out.obj; // "una sfera o un groviglio": basta la sfera
  if (/^aumenta\p{L}* (?:i danni|la durata)/u.test(s) && Object.keys(out).length > 1) return { any: Object.entries(out).flatMap(([g, l]) => l.map(x => ({ ...x, g }))) }; // "più danni alle armi solari e agli Inneschi"
  if (/sfinit/.test(s)) delete out.pen; // "sfinito o reciso": sfinire è di tutti
  return out;
}

/**
 * Le parole chiave dicono chi genera un effetto e chi lo sfrutta guardando solo le parole vicine: "infliggono più danni ai bersagli
 * accecati" sembra accecare. Qui si rilegge la frase intera; quello che non si riconosce resta com'era.
 */
export function trueKws(kws = [], text = '') {
  const roles = {};
  for (const raw of text.split(/(?<=[.!?])\s+|\n+/)) { const s = raw.toLowerCase().replace(/\[[^\]]*\]\s?/g, '').replace(/[’‘]/g, '\'');
    for (const [, , id, , re] of TIES) for (const m of s.matchAll(re)) (roles[id] ||= new Set()).add(gives(s, m.index, m[0]) ? 'genera' : 'sfrutta'); }
  // Le parole verificate non si rileggono: vale la marcatura del server o, dove manca, lo stesso lettore sul testo (keyword-marks.js).
  return kws.filter(k => k.marked || k.id !== 'innesco' || roles.innesco).map(k => k.marked ? k : MARKED.includes(k.id) ? { ...k, ...marksIn(k.id, text) } : roles[k.id] ? { ...k, roles: [...roles[k.id]] } : k).filter(k => k.roles.length || !MARKED.includes(k.id));
}

/** Le parole chiave lette solo dal testo, per i pezzi che dal server arrivano senza (manufatto, bonus dei set). */
export const readKws = (text) => trueKws(TIES.map(([el, , id, label]) => ({ id, label, element: el, roles: [] })), text).filter(k => k.roles.length);

// Chi allunga o ingrandisce un effetto non lo genera: lo sfrutta.
const BOOSTS = /durata maggiore|aumenta\w* la durata|durano di più|dura più a lungo|applichi più|area d'effetto più ampia|hanno una maggiore durata|estend\w+ la durata/i;
const HEALS = /\b(?:ti|vi) cura(?:no)?\b|\bcura(?:ndo|re)\b[^.]{0,40}(?:alleati|te\b)|fornisce salute|rigenerazione della salute/i;
/**
 * Le parole chiave di un aspetto, un frammento o un'esotica, corrette leggendo la frase. Si aggiunge quello che il testo dà
 * davvero e si toglie quello che nomina soltanto; nel dubbio resta com'era.
 */
export function honest(kws = [], text = '') {
  const real = trueKws(TIES.map(([el, , id, label]) => ({ id, label, element: el, roles: [] })), text).filter(k => k.roles.length), byId = new Map(real.map(k => [k.id, k]));
  // "Quando Trascendenza è attiva, questo effetto è amplificato" non parla di Amplificazione.
  let out = kws.filter(k => k.id !== 'amplificazione' || !/effett\w+ (?:è|sono) (?:ulteriormente )?amplificat/i.test(text) || /\bamplificazione\b/i.test(text));
  out = out.map(k => { if (k.marked) return k; const t = byId.get(k.id); return t?.roles.includes('genera') ? { ...k, roles: t.roles } : k; });
  // I plurali che le parole chiave non riconoscono: "rendono scossi i bersagli".
  for (const t of real) if (t.roles.includes('genera') && !out.some(k => k.id === t.id)) out.push(t);
  if (/quando bruci /i.test(text) && !out.some(k => k.id === 'bruciatura')) out.push({ id: 'bruciatura', label: 'Bruciatura', roles: ['sfrutta'] });
  if (HEALS.test(text) && !MARKED.includes('cura')) out = [...out.filter(k => k.id !== 'cura'), { id: 'cura', label: 'Cura', roles: ['genera'] }];
  if (BOOSTS.test(text) && !/fornisc|ottien|conferisc|crea |rende /i.test(text)) out = out.map(k => k.id === 'cura' ? k : k.marked ? k : { ...k, roles: ['sfrutta'] });
  // "Ristoro, Armatura di gelo o Maglia intessuta in base al tipo di danno della super": ne dà uno solo.
  if (/corrispondente alla super equipaggiata[^]*in base all'elemento:/i.test(text)) out = out.map(k => k.element && !k.when ? { ...k, onlyWith: k.element } : k);
  if (/in base al tipo di danno della super/i.test(text)) out = out.map(k => { const t = (!k.marked || k.roles.length) && TIES.find(x => x[2] === k.id); return t && !k.when ? { ...k, roles: ['genera'], onlyWith: t[0] } : k; });
  return out.filter(k => k.roles.length);
}
/** Tiene solo gli effetti che dipendono dalla super scelta. */
export const forSuper = (kws = [], kit = {}) => onlySuper(kws.some(k => k.when) ? hold({ kws }, kit.scene || sceneOf(['super', 'grenade', 'melee'].flatMap(k => (kit[k] || []).map(el => ({ kind: { grenade: 'granata' }[k] || k, element: el }))))).kws : kws, kit);
const onlySuper = (kws, kit) => kws.some(k => k.onlyWith) ? kws.filter(k => !k.onlyWith || !kit.super?.length || kit.super.includes(k.onlyWith)) : kws;

const LACK = {
  any: (l) => `serve ${l}`,
  subclass: (l) => `serve una sottoclasse ${l}`, super: (l) => `serve una super ${l}`, grenade: (l) => `serve una granata ${l}`, melee: (l) => `serve un corpo a corpo ${l}`, ability: (l) => `servono abilità ${l.replace(/solare/g, 'solari')}`, weapon: (l) => `serve un'arma ${l}`,
  damage: (l) => `servono danni ${l.replace(/solare/g, 'solari')}`, pen: (l) => `serve ${l}, che qui nessuno applica`, ben: (l) => `serve ${l}, che qui nessuno dà`, obj: (l) => `servono ${l}, che qui non crei`,
};

/**
 * ctx: { elements: elementi della sottoclasse ([] se non c'è ancora), prism, kit: { melee, grenade, super: [elementi] }, weapons, others: [{ name, kws }] }
 * Torna { dead, lack: perché non si attiva, live: le frasi che funzionano, by: [chi lo attiva: 'sub' o il nome di un'arma] }.
 */
export function readPerk(text = '', { elements = [], prism = false, kit = {}, weapons = [], others = [] } = {}) {
  const known = elements.length > 0, makes = (id) => others.some(o => o.kws?.some(k => k.id === id && k.roles.includes('genera')));
  const by = new Set(), live = [];
  const met = (g, x) => {
    if (g === 'any') return met(x.g, x);
    const sub = elements.includes(x.el), gun = weapons.find(w => w.element === x.el);
    if (g === 'weapon') return gun ? by.add(gun.name) : !weapons.length;
    if (g === 'damage') return sub ? by.add('sub') : gun ? by.add(gun.name) : !known;
    if (!known) return true;
    if (g === 'subclass') return sub || prism ? by.add('sub') : false;
    if (kit[g]) return kit[g].includes(x.el) ? by.add('sub') : false;
    if (sub) return by.add('sub');
    // Un'arma telascura non basta a dire "ho la telascura": conta solo se qualcosa nella build crea davvero quell'effetto.
    return x.id ? makes(x.id) : TIES.some(([el, k, id]) => el === x.el && k === g && makes(id));
  };
  let on = true, lack = '';
  for (const raw of text.split(/(?<=[.!?])\s+|\n+/)) {
    const s = raw.toLowerCase().replace(/\[[^\]]*\]\s?/g, '').replace(/[’‘]/g, '\'').replace(/contrattaccare con [^.]*/, '').trim();
    if (!s) continue;
    const need = asks(s), groups = Object.entries(need), miss = groups.find(([g, l]) => !l.some(x => met(g, x)));
    // Una frase senza condizioni sue segue quella prima: "Raccoglierlo ti dà…" non vale se non lo crei.
    if (groups.length) on = !miss;
    if (miss) lack ||= LACK[miss[0]]([...new Set(miss[1].map(x => x.label || WITH[x.el]))].slice(0, 3).join(' o '));
    if (on) live.push(raw);
  }
  return { dead: !live.length && !!lack, lack, live: live.join(' '), by: [...by] };
}

const WORD = { g: /\bgranat[ae]/, p: /corpo a corpo/ }, GAIN = /ricaric|rigener|energia|più danni|danni aumentati|aument|potenzi|aggiuntiv|second[oa] |crescent/;
/**
 * Un perk che si attiva lavora davvero su granate (g) o corpo a corpo (p)? 2 li rende migliori, 1 parte da loro, 0 li nomina e basta.
 * text: solo le frasi che funzionano (live di readPerk).
 */
export function worksOn(text = '', use, { weapons = [], shields = null } = {}) {
  let best = 0;
  for (const raw of text.split(/(?<=[.!?])\s+|\n+/)) {
    const s = raw.toLowerCase();
    if (!WORD[use]?.test(s) || /danni (?:da )?corpo a corpo (?:subiti|in arrivo)|resistenza ai danni (?:da )?corpo a corpo/.test(s)) continue;
    if (/falcion/.test(s) && !weapons.some(w => w.sub === 33)) continue; // il colpo del falcione non è la tua abilità
    if (/scudo di un combattente/.test(s) && !shields?.length) continue; // senza scudi da rompere non parte mai
    best = Math.max(best, GAIN.test(s) ? 2 : 1);
  }
  return best;
}
