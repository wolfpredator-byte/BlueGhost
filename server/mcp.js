// Server MCP di BlueGhost: Claude lo avvia da solo e ci parla con messaggi JSON-RPC, uno per riga, su stdin e stdout.
// Qui c'è solo il protocollo: gli strumenti girano nel sito acceso (/api/mcp/call), dove stanno manifest e sessione Bungie.
// Su stdout vanno SOLO messaggi del protocollo; il resto va su stderr.
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import readline from 'node:readline';
import { config } from './config.js';
import { TOOLS, INSTRUCTIONS, mcpConfig } from './mcp-tools.js';

const VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const OFF = 'BlueGhost non è acceso: la persona deve avviarlo con "npm start" nella cartella del progetto, poi si può riprovare.';

const send = (msg) => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', ...msg }) + '\n');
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
  if (!msg || typeof msg !== 'object' || Array.isArray(msg) || typeof msg.method !== 'string') {
    // Le risposte (senza method) non si aspettano niente; il resto non è valido.
    if (!msg || !('result' in msg || 'error' in msg)) send({ id: null, error: { code: -32600, message: 'Richiesta non valida' } });
    return;
  }
  if (msg.id === undefined) return; // notifica
  const { id, method, params = {} } = msg;
  switch (method) {
    case 'initialize': return send({ id, result: {
      protocolVersion: VERSIONS.includes(params.protocolVersion) ? params.protocolVersion : VERSIONS[0],
      capabilities: { tools: {} }, serverInfo: { name: 'blueghost', title: 'BlueGhost', version: '0.1.0' }, instructions: INSTRUCTIONS,
    } });
    case 'ping': return send({ id, result: {} });
    case 'tools/list': return send({ id, result: { tools: TOOLS.map(({ run, ...t }) => t) } });
    case 'tools/call':
      if (!TOOLS.some(t => t.name === params.name)) return send({ id, error: { code: -32602, message: `Strumento sconosciuto: ${params.name}` } });
      return send({ id, result: await callSite({ name: params.name, arguments: params.arguments || {} }) });
    default: return send({ id, error: { code: -32601, message: `Metodo non supportato: ${method}` } });
  }
}

readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return;
  let msg;
  try { msg = JSON.parse(line); } catch { return send({ id: null, error: { code: -32700, message: 'JSON non valido' } }); }
  handle(msg).catch((e) => {
    console.error(e);
    if (msg?.id !== undefined) send({ id: msg.id, error: { code: -32603, message: 'Errore interno' } });
  });
});
