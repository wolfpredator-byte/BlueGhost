import zlib from 'node:zlib';

// Estrae il primo file da un archivio ZIP (il manifest Bungie contiene un solo file SQLite).
export function extractFirstEntry(buf) {
  // Cerca l'End Of Central Directory partendo dalla fine.
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('ZIP non valido: EOCD non trovato');
  const cdOffset = buf.readUInt32LE(eocd + 16);
  if (buf.readUInt32LE(cdOffset) !== 0x02014b50) throw new Error('ZIP non valido: central directory');

  const method = buf.readUInt16LE(cdOffset + 10);
  const compSize = buf.readUInt32LE(cdOffset + 20);
  const nameLen = buf.readUInt16LE(cdOffset + 28);
  const localOffset = buf.readUInt32LE(cdOffset + 42);
  const name = buf.toString('utf8', cdOffset + 46, cdOffset + 46 + nameLen);

  if (buf.readUInt32LE(localOffset) !== 0x04034b50) throw new Error('ZIP non valido: local header');
  const lName = buf.readUInt16LE(localOffset + 26);
  const lExtra = buf.readUInt16LE(localOffset + 28);
  const start = localOffset + 30 + lName + lExtra;
  const data = buf.subarray(start, start + compSize);

  if (method === 0) return { name, data };
  if (method === 8) return { name, data: zlib.inflateRawSync(data) };
  throw new Error(`Metodo di compressione ZIP non supportato: ${method}`);
}
