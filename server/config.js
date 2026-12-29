import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Carica un eventuale file .env (KEY=VALUE per riga) senza dipendenze.
const envFile = path.join(root, '.env');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}

export const config = {
  root,
  dataDir: path.join(root, 'data'),
  // Dove stanno le cose che non si possono riscaricare (le sessioni). Su Railway è il volume, che dà da solo il suo percorso:
  // può essere piccolo, perché il manifest resta in dataDir e si riscarica.
  persistDir: process.env.RAILWAY_VOLUME_MOUNT_PATH || path.join(root, 'data'),
  // Immagini estratte dal gioco (mappe e Direttore): fanno parte del codice, così arrivano anche online.
  gameDir: path.join(root, 'content', 'gioco'),
  publicDir: path.join(root, 'public'),
  port: Number(process.env.PORT || 3000),
  locale: process.env.LOCALE || 'it',
  apiKey: process.env.BUNGIE_API_KEY || '',
  // Ogni quante ore controllare se Bungie ha pubblicato un nuovo manifest.
  checkIntervalHours: Number(process.env.CHECK_INTERVAL_HOURS || 6),
  bungieBase: 'https://www.bungie.net',
  // Destiny Data Compendium: senza licenza, solo in locale finché l'autore non dà il permesso (server/compendium.js).
  compendium: process.env.COMPENDIUM === '1',
  // Accesso con Bungie (OAuth). Servono BUNGIE_API_KEY, BUNGIE_CLIENT_ID e, per un client "Confidential", BUNGIE_CLIENT_SECRET.
  clientId: process.env.BUNGIE_CLIENT_ID || '',
  clientSecret: process.env.BUNGIE_CLIENT_SECRET || '',
  // Segreto con cui si cifrano le sessioni salvate. Se manca si usa BUNGIE_CLIENT_SECRET; cambiandolo tutti devono rientrare.
  // Nome Bungie (Nome#1234) o numero dell'account Destiny di chi può collegare i negozi (server/shops.js). Vuoto: solo dal computer del sito.
  siteOwner: (process.env.SITE_OWNER || '').trim(),
  sessionSecret: process.env.SESSION_SECRET || '',
  // HTTPS (HTTPS=1): Bungie accetta solo indirizzi di ritorno https. Il certificato si crea con npm run cert.
  httpsKey: process.env.HTTPS_KEY || path.join(root, 'data', 'certs', 'localhost-key.pem'),
  httpsCert: process.env.HTTPS_CERT || path.join(root, 'data', 'certs', 'localhost-cert.pem'),
  // Profilo finto per provare la pagina del giocatore senza accesso (solo sviluppo): percorso di un file JSON.
  demoProfile: process.env.DEMO_PROFILE || '',
};
config.https = process.env.HTTPS === '1' && fs.existsSync(config.httpsKey) && fs.existsSync(config.httpsCert);
// Indirizzo con cui il sito si vede da fuori: per i link dati a Claude e per il suo accesso. Railway dà da solo il dominio.
config.publicUrl = (process.env.PUBLIC_URL || (process.env.RAILWAY_PUBLIC_DOMAIN ? `https://${process.env.RAILWAY_PUBLIC_DOMAIN}`
  : `${config.https ? 'https' : 'http'}://localhost:${config.port}`)).replace(/\/+$/, '');
config.loginEnabled = !!(config.apiKey && config.clientId);
