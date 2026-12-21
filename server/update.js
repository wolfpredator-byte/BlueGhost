// Uso: npm run update  (oppure npm run update:force per riscaricare comunque)
import { ensureManifest, cleanupOld } from './manifest.js';

const force = process.argv.includes('--force');
const rebuild = process.argv.includes('--rebuild');
const { pointer, updated } = await ensureManifest({ force, rebuild });
cleanupOld(pointer);
console.log(updated ? `Aggiornato alla versione ${pointer.version}` : `Già aggiornato (versione ${pointer.version})`);
