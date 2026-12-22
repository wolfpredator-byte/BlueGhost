// Server MCP di BlueGhost: Claude lo avvia da solo e ci parla con messaggi JSON-RPC, uno per riga, su stdin e stdout.
// Qui c'è solo il protocollo: gli strumenti girano nel sito acceso (/api/mcp/call), dove stanno manifest e sessione Bungie.
// Su stdout vanno SOLO messaggi del protocollo; il resto va su stderr.
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import readline from 'node:readline';
import { config } from './config.js';
import { mcpConfig } from './mcp-tools.js';
import { answer, rpcError } from './mcp-protocol.js';

const OFF = 'BlueGhost non è acceso: la persona deve avviarlo con "npm start" nella cartella del progetto, poi si può riprovare.';

const send = (msg) => process.stdout.write(JSON.stringify(msg) + '\n');
const problem = (text) => ({ content: [{ type: 'text', text }], isError: true });

function callSite(body) {
  return new Promise((resolve) => {
    const { key } = mcpConfig();
    if (!key) return resolve(problem(OFF));
    const data = Buffer.from(JSON.stringify(body));
    const options = { host: 'localhost', port: config.port, path: '/api/mcp/call', method: 'POST', timeout: 60e3,
      headers: { 'Content-Type': 'application/json', 'Content-Length': data.length, 'X-BlueGhost-Key': key } };
    // Il certificato locale non è di un'autorità riconosciuta: mi fido solo di quello del sito.
    if (config.https) options.ca = fs.readFileSync(config.httpsCert);
    const req = (config.https ? https : http).request(options, (res) => {
      let text = '';
      res.setEncoding('utf8');
      res.on('data', (c) => { text += c; });
      res.on('error', () => resolve(problem('BlueGhost ha interrotto la risposta: riprova.')));
      res.on('end', () => {
        let out;
        try { out = JSON.parse(text); } catch { out = null; }
        if (res.statusCode === 200 && out?.content) return resolve(out);
        resolve(problem(res.statusCode === 404 ? 'Il sito acceso è una versione vecchia di BlueGhost: la persona deve riavviarlo.' : `BlueGhost: ${out?.error || `errore ${res.statusCode}`}`));
      });
    });
    req.on('timeout', () => req.destroy(Object.assign(new Error('timeout'), { code: 'TIMEOUT' })));
    req.on('error', (e) => resolve(problem(e.code === 'ECONNREFUSED' ? OFF : e.code === 'TIMEOUT' ? 'BlueGhost non ha risposto in tempo: riprova.' : `BlueGhost non è raggiungibile (${e.code || e.message}).`)));
    req.end(data);
  });
}

async function handle(msg) {
  const out = await answer(msg, (name, args) => callSite({ name, arguments: args }));
  if (out) send(out);
}

readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return;
  let msg;
  try { msg = JSON.parse(line); } catch { return send(rpcError(null, -32700, 'JSON non valido')); }
  handle(msg).catch((e) => {
    console.error(e);
    if (msg?.id !== undefined) send(rpcError(msg.id, -32603, 'Errore interno'));
  });
});
