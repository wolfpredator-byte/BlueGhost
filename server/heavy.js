// I lavori che terrebbero fermo il server per secondi (catalogo del manifest, indici delle pagine lente) girano in un thread a parte.
import { Worker } from 'node:worker_threads';

// Gruppi nell'ordine in cui si preparano: i campi dello Store che riempiono, le richieste che ne hanno bisogno e come si calcolano.
// I moduli si caricano solo nel thread: qui dentro servono i nomi.
export const GROUPS = {
  base: {
    keys: ['collectionCache', 'facetCache', '_armorMods', '_armorSets', '_artifacts', '_tuning', '_briefs', '_mapGroups', '_challenges'],
    routes: ['challenges', 'maps', 'brief'],
    async run(s) {
      const [B, A, P, M, C, { SECTIONS }] = await Promise.all([import('./builder.js'), import('./activity-brief.js'), import('./player.js'), import('./maps.js'), import('./challenges.js'), import('./sections.js')]);
      for (const id of Object.keys(SECTIONS)) s.section(id, {});
      B.armorMods(s); B.armorSets(s); B.artifacts(s); P.tuningMods(s); A.briefList(s); M.mapList(s); C.challengePool(s);
      for (const id of ['armi', 'armature', 'estetica']) s.collectionIndex(id);
    },
  },
  estetica: { keys: ['_cosmetics'], routes: ['cosmetics'], async run(s) { (await import('./cosmetics.js')).cosmetics(s); } },
  attivita: {
    keys: ['_triumphHome', '_activityArt', '_artLower', '_activityAll', '_activityHub', '_lootIndex', '_triumphCats'],
    routes: ['trionfi', 'trionfo', 'attivita', 'attivita-hub', 'attivita-settimana'],
    async run(s) {
      const [T, H, A] = await Promise.all([import('./triumph.js'), import('./activity-hub.js'), import('./activity.js')]);
      s._triumphHome = T.triumphHome(s, null, false);
      const first = H.activityHub(s).groups[0]?.activities[0];
      if (first) A.activityPage(s, first.hash);
    },
  },
  lore: {
    keys: ['_loreIndex', '_loreArchive', '_loreCorpus', '_loreTimeline', '_loreCategories'],
    routes: ['lore', 'lorefor', 'lorearchivio', 'lorestoria', 'lorevoce', 'lorecategorie', 'lorecategoria'],
    async run(s) {
      const [L, A, T, C] = await Promise.all([import('./lore.js'), import('./lore-archive.js'), import('./lore-timeline.js'), import('./lore-categories.js')]);
      L.loreIndex(s); A.loreArchive(s); T.loreTimeline(s); C.loreCategories(s);
    },
  },
  collezioni: {
    keys: ['_collections'], routes: ['collezione'],
    async run(s) {
      const C = await import('./collections.js'), R = s.roots();
      for (const h of [R.collectionRootNode, R.badgesRootNode, R.exoticCatalystsRootNodeHash, R.medalsRootNodeHash]) if (h) C.collectionNode(s, h, null);
      C.prepareCollections(s);
    },
  },
};

export const dump = (store, keys) => Object.fromEntries(keys.filter(k => store[k] !== undefined).map(k => [k, store[k]]));

function start(workerData, { transfer, onMessage }) {
  const worker = new Worker(new URL('./heavy-worker.js', import.meta.url), { workerData, transferList: transfer });
  const end = new Promise((ok, no) => {
    let done = false;
    worker.on('message', (m) => { if (m.done) done = true; else onMessage(m); });
    worker.on('error', no);
    worker.on('exit', (code) => done ? ok() : no(new Error(`lavoro interrotto (codice ${code})`)));
  });
  return { worker, end };
}

export function catalogJob({ zipped, ...rest }, onPhase) {
  // Il file scaricato passa al thread senza copie.
  const z = zipped && new Uint8Array(zipped.buffer, zipped.byteOffset, zipped.length);
  return start({ job: 'catalog', zipped: z, ...rest }, { transfer: z ? [z.buffer] : [], onMessage: (m) => onPhase(m.phase) }).end;
}

let current = null; // { store, worker, waits: gruppo → { promise, ok } }

// Prepara in disparte gli indici di questo manifest; chi apre prima una pagina lenta aspetta il suo gruppo, senza fermare gli altri.
export function warmStore(store, log = console.log) {
  current?.worker.terminate();
  const waits = {}, t0 = Date.now();
  for (const g of Object.keys(GROUPS)) { let ok; waits[g] = { promise: new Promise(r => { ok = r; }), ok }; }
  const { worker, end } = start({ job: 'warm', pointer: store.pointer }, { onMessage: ({ group, data, error }) => {
    if (error) log(`Preparazione di ${group} non riuscita: ${error}`);
    else if (current?.store === store) for (const [k, v] of Object.entries(data)) store[k] ??= v;
    waits[group].ok();
  } });
  current = { store, worker, waits };
  end.then(() => log(`Pagine pronte in ${((Date.now() - t0) / 1000).toFixed(1)} s`), (e) => { if (current?.worker === worker) log(`Preparazione delle pagine interrotta: ${e.message}`); })
    .finally(() => Object.values(waits).forEach(w => w.ok())); // se qualcosa va storto si calcola al momento, come prima
}

const groupOf = new Map(Object.entries(GROUPS).flatMap(([g, { routes }]) => routes.map(r => [r, g])));
export const warmFor = (route) => { const g = groupOf.get(route); return g ? current?.waits[g].promise : null; };
