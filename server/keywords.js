// Parole chiave del gioco (i "verbi" delle sottoclassi e i benefici più usati), con i termini della versione italiana.
// Servono a collegare perk, aspetti, frammenti, mod ed esotiche che parlano della stessa cosa: chi la genera e chi ne approfitta.
// I modelli si applicano al testo in minuscolo. Sono termini italiani: con il multilingua servirà un elenco per lingua.

export const KEYWORDS = [
  // Arco
  { id: 'scossa', label: 'Scossa', element: 'arco', re: /\bscoss[ae]\b/ },
  { id: 'accecamento', verb: true, label: 'Accecamento', element: 'arco', re: /\baccecament|\baccec[ai]/ },
  { id: 'amplificazione', label: 'Amplificazione', element: 'arco', re: /\bamplificazion|\bamplificat[oi]\b/ },
  { id: 'traccia-ionica', label: 'Traccia ionica', element: 'arco', re: /\btracc(?:ia|e) ionic/ },
  { id: 'carica-fulmine', label: 'Carica di fulmine', element: 'arco', re: /\bcaric(?:a|he) di fulmin/ },
  // Solare
  { id: 'bruciatura', verb: true, label: 'Bruciatura', element: 'solare', re: /\bbruciatur|\bbruci(?:a|ano|ando|are|ati|i)\b/ },
  { id: 'innesco', label: 'Innesco solare', element: 'solare', re: /\binnesc(?:o|hi)\b/ },
  { id: 'radiante', label: 'Radiante', element: 'solare', re: /\bradiant/ },
  { id: 'ristoro', label: 'Ristoro', element: 'solare', re: /\bristoro\b/ },
  { id: 'cura', label: 'Cura', element: 'solare', re: /\bcura\b|\bcur(?:ano|ando|are|ti)\b/ },
  { id: 'pirospirito', label: 'Pirospirito', element: 'solare', re: /\bpirospirit/ },
  { id: 'macchia-solare', label: 'Macchia solare', element: 'solare', re: /\bmacchi[ae] solar/ },
  // Vuoto
  { id: 'volatile', label: 'Volatile', element: 'vuoto', re: /\bvolatil/ },
  { id: 'indebolimento', verb: true, label: 'Indebolimento', element: 'vuoto', re: /\bindebol/ },
  { id: 'soppressione', label: 'Soppressione', element: 'vuoto', re: /\bsoppress/ },
  { id: 'invisibilita', label: 'Invisibilità', element: 'vuoto', re: /\binvisibil/ },
  { id: 'divoramento', label: 'Divoramento', element: 'vuoto', re: /\bdivorament/ },
  { id: 'breccia', label: 'Breccia da vuoto', element: 'vuoto', re: /\bbrecc(?:ia|e) da vuoto/ },
  { id: 'protezione-aggiuntiva', label: 'Protezione aggiuntiva', element: 'vuoto', re: /\bprotezione aggiuntiva/ },
  // Stasi
  { id: 'rallentamento', verb: true, label: 'Rallentamento', element: 'stasi', re: /\brallent/ },
  { id: 'congelamento', verb: true, label: 'Congelamento', element: 'stasi', re: /\bcongel/ },
  { id: 'frantumare', verb: true, label: 'Frantumare', element: 'stasi', re: /\bfrantum/ },
  { id: 'cristallo', label: 'Cristallo di stasi', element: 'stasi', re: /\bcristall[oi] di stasi/ },
  { id: 'armatura-gelo', label: 'Armatura di gelo', element: 'stasi', re: /\barmatura di gelo/ },
  // Telascura
  { id: 'sbrogliamento', verb: true, label: 'Sbrogliamento', element: 'telascura', re: /\bsbrogl/ },
  { id: 'sospensione', verb: true, label: 'Sospensione', element: 'telascura', re: /\bsospensi|\bsospes[io]\b|\bsospend/ },
  { id: 'recisione', verb: true, label: 'Recisione', element: 'telascura', re: /\brecision|\brecid/ },
  { id: 'tessutoide', label: 'Tessutoidi', element: 'telascura', re: /\btessutoid/ },
  { id: 'maglia-intessuta', label: 'Maglia intessuta', element: 'telascura', re: /\bmaglia intessut/ },
  // Generali
  { id: 'sfere', label: 'Sfere di Potere', element: null, re: /\bsfer[ae] di potere/ },
  { id: 'trascendenza', label: 'Trascendenza', element: 'prismatico', re: /\btrascendenz/ },
];

// "Genera" se nella stessa frase, prima della parola chiave, c'è un verbo che la produce o la applica
// ("infligge Scossa", "rende volatili", "crea un pirospirito"); altrimenti "sfrutta" ("sconfiggere i bersagli volatili…").
// È un'euristica: va bene per orientarsi, non è una regola del gioco.
const PRODUCE = /\b(infligg|applic|rend|conferisc|fornisc|forniscono|cre[ai]|crean|generan?|gener[ai]|ottien|ottenete|ottenere|diventan?|lanci|scagli|evoc|sprigion|rilasci|emett|attiv)\w*\b[^.;:!?]{0,45}$/;

const VERB_END = /(isce|iscono|ano|ono|ando|endo|[ae])$/;
const NOUN_END = /(tura|mento|ione|ante|ile|ili|ata|ate|ati|ato)$/;

export function matchKeywords(text) {
  const t = (text || '').toLowerCase();
  if (!t) return [];
  const out = [];
  for (const k of KEYWORDS) {
    // Ogni menzione conta: lo stesso frammento può generare una cosa e poi sfruttarla.
    const roles = new Set();
    for (const m of t.matchAll(new RegExp(k.re.source, 'g'))) {
      const start = Math.max(t.lastIndexOf('.', m.index), t.lastIndexOf('\n', m.index), t.lastIndexOf(';', m.index)) + 1;
      // "Le granate indeboliscono i bersagli": la parola chiave è il verbo stesso, quindi la genera.
      const word = t.slice(m.index).match(/^[a-zà-ù]+/)?.[0] || '';
      const isVerb = k.verb && VERB_END.test(word) && !NOUN_END.test(word);
      roles.add(isVerb || PRODUCE.test(t.slice(start, m.index)) ? 'genera' : 'sfrutta');
    }
    for (const role of roles) out.push({ id: k.id, role });
  }
  return out;
}
