// I personaggi da cui può partire una build (#/b-nuovo?da=personaggio). I loro pezzi non si toccano: lo Spettro migliora il resto.
// "why" dice perché quel pezzo è suo: "nel gioco" vuol dire che lo dicono la descrizione o la storia dell'oggetto; il resto viene dalla storia di Destiny.
export const CHARACTERS = [
  { id: 'cayde', name: 'Cayde-6', cls: 1, gun: 'Asso di picche', armor: 'Pantaloni Fortunati', super: /^Pistola d'oro/, why: 'L\'Asso di picche è nel suo testamento, nel gioco. Anche i Pantaloni Fortunati sono suoi: la frase dell\'oggetto la dice lui. La Pistola d\'oro è la super del pistolero.' },
  { id: 'shin', name: 'Shin Malphur', cls: 1, gun: 'Ultima Parola', super: /^Pistola d'oro/, why: 'L\'Ultima Parola, nel gioco, porta la sua dedica. La Pistola d\'oro è la super con cui lo ricorda la storia.' },
  { id: 'ana', name: 'Ana Bray', cls: 1, gun: 'Lancia di Polaris', super: /^Pistola d'oro/, why: 'La Lancia di Polaris, nel gioco, ha una frase sua: è il fucile della sua famiglia. È una pistolera.' },
  { id: 'saint', name: 'Saint-14', cls: 0, gun: 'Bastione', armor: 'Casco di Saint-14', super: /alba/i, why: 'Casco e fucile, nel gioco, portano il suo nome e le sue parole. La cupola da vuoto è la sua super.' },
  { id: 'corvo', name: 'Il Corvo', cls: 1, gun: 'Falco Lunare', why: 'La storia di Falco Lunare, nel gioco, parla di lui. La super la scegli tu.' },
  { id: 'ikora', name: 'Ikora Rey', cls: 2, super: /^Bomba nova|^Nova/i, why: 'È una stregona del vuoto, e la Bomba nova è la sua super. Le esotiche le scegli tu.' },
];
