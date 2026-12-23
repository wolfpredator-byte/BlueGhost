// File cifrati (AES-256-GCM) nella cartella che sopravvive ai riavvii: sessioni di Bungie e permessi dati a Claude.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { config } from './config.js';

// Senza un segreto non si salva niente: tenere la chiave accanto al file non proteggerebbe i dati.
const secret = config.sessionSecret || config.clientSecret;
export const hasSecret = !!secret;
// Una chiave diversa per ogni uso. Senza segreto è casuale: vale fino al riavvio.
const fallback = crypto.randomBytes(32);
export const keyFor = (use) => Buffer.from(crypto.hkdfSync('sha256', secret || fallback, 'blueghost', use, 32));
export const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

// keep: dati che non si possono rifare. Se il file non si legge più se ne tiene una copia, prima che venga riscritto.
export function vault(name, use, label, { keep = false } = {}) {
  const file = path.join(config.persistDir, name), key = keyFor(use);
  return {
    file,
    read() {
      if (!hasSecret || !fs.existsSync(file)) return [];
      try {
        const b = fs.readFileSync(file);
        const d = crypto.createDecipheriv('aes-256-gcm', key, b.subarray(0, 12), { authTagLength: 16 });
        d.setAuthTag(b.subarray(12, 28));
        return JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8'));
      } catch (e) {
        // File rovinato o segreto cambiato: si riparte da zero, bisogna solo accedere di nuovo.
        console.error(`${label} salvate non leggibili, si riparte da zero:`, e.message);
        if (keep) fs.copyFileSync(file, `${file}.${Date.now()}.vecchio`);
        return [];
      }
    },
    write(list) {
      if (!hasSecret) return false;
      try {
        const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', key, iv);
        const body = Buffer.concat([c.update(JSON.stringify(list), 'utf8'), c.final()]);
        fs.mkdirSync(config.persistDir, { recursive: true });
        fs.writeFileSync(`${file}.tmp`, Buffer.concat([iv, c.getAuthTag(), body]), { mode: 0o600 });
        fs.renameSync(`${file}.tmp`, file);
        return true;
      } catch (e) {
        console.error(`${label} non salvate:`, e.message); // il sito continua a funzionare con quelle in memoria
        return false;
      }
    },
  };
}
