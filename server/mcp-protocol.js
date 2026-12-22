// Il protocollo MCP (messaggi JSON-RPC), uguale per Claude sul computer (server/mcp.js) e per il sito online (server/mcp-remote.js).
import { TOOLS, INSTRUCTIONS } from './mcp-tools.js';

export const VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
export const rpcError = (id, code, message, data) => ({ jsonrpc: '2.0', id, error: { code, message, ...(data ? { data } : {}) } });

// Risposta a un messaggio, oppure null se non ne aspetta (notifiche e risposte). call esegue uno strumento.
export async function answer(msg, call) {
  if (!msg || typeof msg !== 'object' || Array.isArray(msg) || typeof msg.method !== 'string') {
    return msg && typeof msg === 'object' && !Array.isArray(msg) && ('result' in msg || 'error' in msg) ? null : rpcError(null, -32600, 'Richiesta non valida');
  }
  if (msg.id === undefined) return null;
  const { id, method } = msg, params = msg.params || {};
  const ok = (result) => ({ jsonrpc: '2.0', id, result });
  switch (method) {
    case 'initialize': return ok({
      protocolVersion: VERSIONS.includes(params.protocolVersion) ? params.protocolVersion : VERSIONS[0],
      capabilities: { tools: {} }, serverInfo: { name: 'blueghost', title: 'BlueGhost', version: '0.1.0' }, instructions: INSTRUCTIONS,
    });
    case 'ping': return ok({});
    case 'tools/list': return ok({ tools: TOOLS.map(({ run, ...t }) => t) });
    case 'tools/call':
      if (!TOOLS.some(t => t.name === params.name)) return rpcError(id, -32602, `Strumento sconosciuto: ${params.name}`);
      return ok(await call(params.name, params.arguments || {}));
    default: return rpcError(id, -32601, `Metodo non supportato: ${method}`);
  }
}
