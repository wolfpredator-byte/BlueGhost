// Crea un certificato https per localhost in data/certs (serve perché Bungie accetta solo indirizzi di ritorno https).
// Usa openssl: quello nel PATH oppure quello che arriva con Git per Windows. Uso: npm run cert
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { config } from '../server/config.js';

const dir = path.dirname(config.httpsKey);
fs.mkdirSync(dir, { recursive: true });
const candidates = ['openssl', 'C:\\Program Files\\Git\\usr\\bin\\openssl.exe', 'C:\\Program Files\\Git\\mingw64\\bin\\openssl.exe'];
const args = ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-sha256', '-days', '825', '-subj', '/CN=localhost',
  '-addext', 'subjectAltName=DNS:localhost,IP:127.0.0.1', '-keyout', config.httpsKey, '-out', config.httpsCert];
for (const bin of candidates) {
  try {
    execFileSync(bin, args, { stdio: 'ignore' });
    console.log(`Certificato creato in ${dir}. Metti HTTPS=1 nel .env e riavvia il server: partirà su https://localhost:${config.port}`);
    console.log('Il browser avviserà che il certificato non è verificato: è normale in locale, scegli "Continua".');
    process.exit(0);
  } catch { /* prova il prossimo */ }
}
console.error('openssl non trovato: installa Git per Windows (lo include) oppure crea il certificato a mano.');
process.exit(1);
