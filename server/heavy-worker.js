// Lavori pesanti fuori dal server (server/heavy.js): mentre girano, il sito continua a rispondere.
import fs from 'node:fs';
import { parentPort, workerData } from 'node:worker_threads';
import { extractFirstEntry } from './zip.js';
import { buildCatalog } from './manifest.js';
import { Store } from './db.js';
import { GROUPS, dump } from './heavy.js';

// Scompatta il manifest appena scaricato (se c'è) e ne ricava il catalogo.
function catalog({ zipped, worldPath, catalogPath, version, roots }) {
  if (zipped) {
    parentPort.postMessage({ phase: 'extract' });
    fs.writeFileSync(worldPath + '.tmp', extractFirstEntry(Buffer.from(zipped)).data);
    fs.renameSync(worldPath + '.tmp', worldPath);
  }
  parentPort.postMessage({ phase: 'catalog' });
  buildCatalog(worldPath, catalogPath + '.tmp', version, roots);
  fs.renameSync(catalogPath + '.tmp', catalogPath);
  parentPort.postMessage({ done: true });
}

// Calcola gli indici delle pagine lente, un gruppo alla volta, e li consegna già pronti.
async function warm({ pointer }) {
  const store = new Store(pointer);
  for (const [group, g] of Object.entries(GROUPS)) {
    try {
      await g.run(store);
      parentPort.postMessage({ group, data: dump(store, g.keys) });
    } catch (e) { parentPort.postMessage({ group, error: e.message }); }
  }
  store.close();
  parentPort.postMessage({ done: true });
}

await { catalog, warm }[workerData.job](workerData);
