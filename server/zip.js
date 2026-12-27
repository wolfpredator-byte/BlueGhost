import fs from 'node:fs';
import zlib from 'node:zlib';
import { pipeline } from 'node:stream/promises';

// Estrae su disco il primo file di un archivio ZIP (il manifest Bungie contiene un solo file SQLite).
// Si legge e si scrive a pezzi: il file scompattato pesa centinaia di MB e in memoria farebbe cadere un server piccolo.
export async function extractFirstEntry(zipPath, outPath) {
  const fd = fs.openSync(zipPath, 'r');
  let start, compSize, size, method;
  try {
    const read = (pos, len) => { const b = Buffer.alloc(len); return b.subarray(0, fs.readSync(fd, b, 0, len, pos)); };
    const total = fs.fstatSync(fd).size;
    // Cerca l'End Of Central Directory partendo dalla fine.
    const tail = read(Math.max(0, total - 65557), Math.min(total, 65557));
    let eocd = -1;
    for (let i = tail.length - 22; i >= 0; i--) if (tail.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) throw new Error('ZIP non valido: EOCD non trovato');
    const cd = read(tail.readUInt32LE(eocd + 16), 46);
    if (cd.length < 46 || cd.readUInt32LE(0) !== 0x02014b50) throw new Error('ZIP non valido: central directory');
    method = cd.readUInt16LE(10);
    compSize = cd.readUInt32LE(20);
    size = cd.readUInt32LE(24);
    const localOffset = cd.readUInt32LE(42), local = read(localOffset, 30);
    if (local.length < 30 || local.readUInt32LE(0) !== 0x04034b50) throw new Error('ZIP non valido: local header');
    start = localOffset + 30 + local.readUInt16LE(26) + local.readUInt16LE(28);
  } finally { fs.closeSync(fd); }
  if (method !== 0 && method !== 8) throw new Error(`Metodo di compressione ZIP non supportato: ${method}`);
  const from = fs.createReadStream(zipPath, { start, end: start + compSize - 1 }), to = fs.createWriteStream(outPath);
  await (method === 8 ? pipeline(from, zlib.createInflateRaw({ chunkSize: 256 * 1024 }), to) : pipeline(from, to));
  if (fs.statSync(outPath).size !== size) throw new Error('ZIP non valido: file estratto incompleto');
}
