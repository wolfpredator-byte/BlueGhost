// Lavori pesanti fuori dal server (server/heavy.js): mentre girano, il sito continua a rispondere.
import fs from 'node:fs';
import { parentPort, workerData } from 'node:worker_threads';
import { extractFirstEntry } from './zip.js';
import { buildCatalog } from './manifest.js';
import { Store } from './db.js';
import { GROUPS, dump } from './heavy.js';

// Scompatta il manifest appena scaricato (se c'è) e ne ricava il catalogo.
async function catalog({ zipPath, worldPath, catalogPath, version, roots }) {
  if (zipPath) {
    parentPort.postMessage({ phase: 'extract' });
    await extractFirstEntry(zipPath, worldPath + '.tmp');
    fs.renameSync(worldPath + '.tmp', worldPath);
    fs.rmSync(zipPath);
  }
  parentPort.postMessage({ phase: 'catalog' });
  buildCatalog(worldPath, catalogPath + '.tmp', version, roots);
  fs.renameSync(catalogPath + '.tmp', catalogPath);
  parentPort.postMessage({ done: true });
}

// Calcola gli indici delle pagine lente, un gruppo alla volta, e li consegna già pronti.
async function warm({ pointer }) {
  const store = new Store(pointer);
  store.maxDefs = 1500; // meno definizioni in memoria: qui conta il picco, non la velocità
  for (const [group, g] of Object.entries(GROUPS)) {
    try {
      await g.run(store);
      parentPort.postMessage({ group, data: dump(store, g.keys) });
      for (const k of g.keys) delete store[k]; // consegnati: qui non servono più
    } catch (e) { parentPort.postMessage({ group, error: e.message }); }
  }
  store.close();
  parentPort.postMessage({ done: true });
}

await { catalog, warm }[workerData.job](workerData);
