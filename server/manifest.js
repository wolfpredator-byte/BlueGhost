import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { config } from './config.js';
import { extractFirstEntry } from './zip.js';
import { classify } from './sections.js';
import { matchKeywords } from './keywords.js';

const pointerFile = () => path.join(config.dataDir, `current_${config.locale}.json`);

async function bungieFetch(urlPath) {
  const headers = config.apiKey ? { 'X-API-Key': config.apiKey } : {};
  const res = await fetch(config.bungieBase + urlPath, { headers });
  if (!res.ok) throw new Error(`Bungie ${res.status} ${res.statusText} su ${urlPath}`);
  return res;
}

export async function getRemoteManifest() {
  const res = await bungieFetch('/Platform/Destiny2/Manifest/');
  const body = await res.json();
  if (body.ErrorCode !== 1) throw new Error(`Errore API Bungie: ${body.Message}`);
  return body.Response;
}

export function readPointer() {
  try { return JSON.parse(fs.readFileSync(pointerFile(), 'utf8')); } catch { return null; }
}

// Ricava un nome leggibile da qualunque definizione.
export function nameOf(def) {
  const dp = def.displayProperties || {};
  return dp.name || def.progressDescription || def.statName || def.title || def.name
    || def.originalDisplayProperties?.name || def.setData?.questLineName || '';
}

function descriptionOf(def) {
  const dp = def.displayProperties || {};
  return dp.description || def.flavorText || def.statDescription || def.subtitle || '';
}

function iconOf(def) {
  const dp = def.displayProperties || {};
  return dp.icon || def.iconPath || def.foreground || def.highResForeground || def.originalDisplayProperties?.icon || def.displayProperties?.iconSequences?.[0]?.frames?.[0] || '';
}

// Tipi di attività che non sono contenuti giocabili (filmati, partite private): nascosti per default.
const HIDDEN_ACTIVITY_TYPES = new Set([1838596016, 2516284680, 4260058063, 146907730]);
// Storia, missioni ed esplorazione: se un'attività esiste anche in una playlist (assalti, Crogiolo…), la voce principale è quella della playlist.
const STORY_TYPES = new Set([147238405, 1299744814, 1686739444, 2201105581, 2694988718, 2911768360, 2962101345, 556925641, 951708808, 3497767639]);

// Radici dell'albero di presentazione (Trionfi, Titoli, Collezioni…), da /Platform/Settings.
// Valori di riserva nel caso l'endpoint non risponda.
const DEFAULT_ROOTS = {
  activeTriumphsRootNodeHash: 1866538467, activeSealsRootNodeHash: 616318467,
  legacyTriumphsRootNodeHash: 3215903653, legacySealsRootNodeHash: 1881970629,
  collectionRootNode: 3790247699, badgesRootNode: 498211331, loreRootNodeHash: 1993337477,
  exoticCatalystsRootNodeHash: 2642502414, metricsRootNode: 1074663644, medalsRootNodeHash: 3901403713,
};

async function getRoots() {
  try {
    const res = await bungieFetch('/Platform/Settings/');
    const s = (await res.json()).Response?.destiny2CoreSettings;
    if (s) return Object.fromEntries(Object.keys(DEFAULT_ROOTS).map(k => [k, s[k] || DEFAULT_ROOTS[k]]));
  } catch { /* uso i valori di riserva */ }
  return DEFAULT_ROOTS;
}

function buildCatalog(worldPath, catalogPath, version, roots) {
  const world = new DatabaseSync(worldPath, { readOnly: true });
  if (fs.existsSync(catalogPath)) fs.rmSync(catalogPath);
  const cat = new DatabaseSync(catalogPath);
  cat.exec(`
    PRAGMA journal_mode = OFF; PRAGMA synchronous = OFF;
    CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT);
    CREATE TABLE tables (name TEXT PRIMARY KEY, total INTEGER, named INTEGER);
    CREATE TABLE catalog (
      tbl TEXT NOT NULL, id TEXT NOT NULL, name TEXT, name_lc TEXT, description TEXT, icon TEXT,
      item_type INTEGER, item_sub_type INTEGER, type_name TEXT, tier_type INTEGER, tier_name TEXT,
      class_type INTEGER, damage_type_hash INTEGER, redacted INTEGER DEFAULT 0, sort_index INTEGER,
      base_key TEXT, base_name TEXT, image TEXT, plug_cat TEXT, rank INTEGER, sec TEXT, sec_tab TEXT,
      PRIMARY KEY (tbl, id)
    ) WITHOUT ROWID;
    -- Categorie di ogni oggetto (DestinyItemCategoryDefinition), per le sezioni del sito.
    CREATE TABLE item_cats (cat INTEGER, id TEXT, PRIMARY KEY (cat, id)) WITHOUT ROWID;
    -- Parole chiave (server/keywords.js) nei testi di perk, aspetti, frammenti, mod ed esotiche: genera / sfrutta.
    CREATE TABLE kw (kw TEXT, id TEXT, role TEXT, PRIMARY KEY (kw, id, role)) WITHOUT ROWID;
    -- Indice inverso: la definizione (src_tbl, src_id) cita l'hash dst tramite la chiave "key".
    CREATE TABLE tblnames (i INTEGER PRIMARY KEY, name TEXT);
    CREATE TABLE keynames (i INTEGER PRIMARY KEY, name TEXT UNIQUE);
    CREATE TABLE refs (dst INTEGER, src_tbl INTEGER, src_id INTEGER, key INTEGER, PRIMARY KEY (dst, src_tbl, src_id, key)) WITHOUT ROWID;
  `);
  const ins = cat.prepare(`INSERT OR REPLACE INTO catalog VALUES (${Array(22).fill('?').join(',')})`);
  const insCat = cat.prepare(`INSERT OR IGNORE INTO item_cats VALUES (?,?)`);
  const insKw = cat.prepare(`INSERT OR IGNORE INTO kw VALUES (?,?,?)`);
  const insTable = cat.prepare(`INSERT INTO tables VALUES (?,?,?)`);
  const insRef = cat.prepare(`INSERT OR IGNORE INTO refs VALUES (?,?,?,?)`);
  const insKey = cat.prepare(`INSERT INTO keynames VALUES (?,?)`);

  const tableNames = world.prepare(`SELECT name FROM sqlite_master WHERE type='table' ORDER BY name`).all().map(r => r.name);
  const tblIndex = new Map(tableNames.map((t, i) => [t, i]));
  const insTblName = cat.prepare(`INSERT INTO tblnames VALUES (?,?)`);
  for (const [t, i] of tblIndex) insTblName.run(i, t);

  // Tutti gli hash esistenti, per tenere solo i riferimenti che puntano a qualcosa di reale.
  const known = new Set();
  for (const t of tableNames) {
    const cols = world.prepare(`PRAGMA table_info("${t}")`).all().map(c => c.name);
    if (!cols.includes('id')) continue;
    for (const r of world.prepare(`SELECT id FROM "${t}"`).iterate()) known.add(Number(r.id) >>> 0);
  }
  // Nomi dei tipi di attività, per raggruppare le attività.
  const activityTypes = new Map();
  if (tblIndex.has('DestinyActivityTypeDefinition')) {
    for (const r of world.prepare(`SELECT id, json FROM DestinyActivityTypeDefinition`).iterate()) {
      activityTypes.set(Number(r.id) >>> 0, JSON.parse(r.json).displayProperties?.name || '');
    }
  }

  // Descrizioni dei perk: molti plug (frammenti, perk delle esotiche) hanno il testo solo lì.
  const perkText = new Map();
  if (tblIndex.has('DestinySandboxPerkDefinition')) {
    for (const r of world.prepare(`SELECT id, json FROM DestinySandboxPerkDefinition`).iterate()) {
      const d = JSON.parse(r.json);
      if (d.isDisplayable && d.displayProperties?.description) perkText.set(Number(r.id) >>> 0, d.displayProperties.description);
    }
  }
  const itemById = world.prepare(`SELECT json FROM DestinyInventoryItemDefinition WHERE id = ?`);
  const textOf = (d) => [d.displayProperties?.description, ...(d.perks || []).map(p => perkText.get(p.perkHash >>> 0))].filter(Boolean).join('\n');
  // Plug che parlano di gioco (perk, abilità, mod), non di estetica.
  const COSMETIC = /skins|shader|ornament|emote|hologram|spawnfx|transmat|tracker|kill_vfx|_glow|empty|masterworks|v300\.plugs|crafting|mementos/;
  // Testo su cui cercare le parole chiave: il plug stesso, oppure per le esotiche il loro perk intrinseco.
  const keywordText = (def) => {
    if (def.itemType === 19) return COSMETIC.test(def.plug?.plugCategoryIdentifier || '') ? '' : textOf(def);
    if ([2, 3].includes(def.itemType) && def.inventory?.tierType === 6) {
      const parts = [textOf(def)];
      for (const se of def.sockets?.socketEntries || []) {
        if (!se.singleInitialItemHash) continue;
        const r = itemById.get(se.singleInitialItemHash | 0);
        const p = r && JSON.parse(typeof r.json === 'string' ? r.json : Buffer.from(r.json).toString('utf8'));
        if (['intrinsics', 'frames'].includes(p?.plug?.plugCategoryIdentifier)) parts.push(textOf(p));
      }
      return parts.join('\n');
    }
    return '';
  };

  const keyIds = new Map();
  const keyId = (k) => {
    let i = keyIds.get(k);
    if (i === undefined) { i = keyIds.size; keyIds.set(k, i); insKey.run(i, k); }
    return i;
  };
  // Le versioni "lite" duplicano gli oggetti: non le usiamo come sorgente.
  const skipRefSources = new Set(['DestinyInventoryItemLiteDefinition']);
  const collectRefs = (def, srcTbl, srcId) => {
    const walk = (v, key) => {
      if (Array.isArray(v)) { for (const x of v) walk(x, key); return; }
      if (v && typeof v === 'object') {
        for (const [k, x] of Object.entries(v)) {
          if (/^\d{4,}$/.test(k)) {
            const n = Number(k) >>> 0;
            if (n !== srcId && known.has(n)) insRef.run(n, srcTbl, srcId, keyId(key || 'map'));
          }
          walk(x, /^\d+$/.test(k) ? key : k);
        }
        return;
      }
      if (typeof v === 'number' && key && key !== 'hash' && /hash(es)?$/i.test(key)) {
        const n = v >>> 0;
        if (n !== srcId && known.has(n)) insRef.run(n, srcTbl, srcId, keyId(key));
      }
    };
    walk(def);
  };

  cat.exec('BEGIN');
  for (const tbl of tableNames) {
    let total = 0, named = 0;
    const isItem = tbl === 'DestinyInventoryItemDefinition';
    const isActivity = tbl === 'DestinyActivityDefinition';
    for (const row of world.prepare(`SELECT * FROM "${tbl}"`).iterate()) {
      const raw = typeof row.json === 'string' ? row.json : Buffer.from(row.json).toString('utf8');
      let def;
      try { def = JSON.parse(raw); } catch { continue; }
      const id = row.id !== undefined ? String(Number(row.id) >>> 0) : String(row.key);
      const name = nameOf(def);
      total++; if (name) named++;
      let hidden = def.redacted || def.blacklisted ? 1 : 0;
      let typeName = null, baseName = name, baseKey = null, image = null, rank = def.index ?? 0;

      if (isItem) {
        typeName = def.itemTypeDisplayName || null;
        baseKey = `${name.toLowerCase()}|${typeName || ''}|${def.inventory?.tierType ?? ''}|${def.classType ?? ''}`;
        image = def.screenshot || null;
        // Versione "principale" di un oggetto con più hash: quella con collezionabile, poi immagine, poi la più recente.
        rank = (def.collectibleHash ? 4e7 : 0) + (def.screenshot ? 2e7 : 0) + (def.index ?? 0);
        for (const c of def.itemCategoryHashes || []) insCat.run(c >>> 0, id);
        if (name && !hidden) for (const k of matchKeywords(keywordText(def))) insKw.run(k.id, id, k.role);
      } else if (isActivity) {
        const t = def.activityTypeHash >>> 0;
        typeName = activityTypes.get(t) || null;
        if (!typeName || HIDDEN_ACTIVITY_TYPES.has(t)) hidden = 1;
        baseName = def.originalDisplayProperties?.name || name;
        // Una voce per attività: le versioni (difficoltà, privata, con matchmaking, la stessa missione nella
        // campagna o in una playlist) si vedono aprendo la scheda.
        baseKey = baseName.toLowerCase();
        image = def.pgcrImage || null;
        rank = (name === baseName ? 4e7 : 0) + (def.displayProperties?.hasIcon ? 2e7 : 0) + (STORY_TYPES.has(t) ? 0 : 1e7) - (def.index ?? 0);
      }

      ins.run(
        tbl, id, name, name.toLowerCase(), descriptionOf(def) || (isItem ? textOf(def) : ''), iconOf(def),
        isItem ? def.itemType ?? null : null,
        isItem ? def.itemSubType ?? null : null,
        typeName,
        isItem ? def.inventory?.tierType ?? null : null,
        isItem ? def.inventory?.tierTypeName || null : null,
        isItem ? def.classType ?? null : null,
        isItem ? def.defaultDamageTypeHash ?? null : null,
        hidden,
        def.index ?? null,
        baseKey, baseName, image,
        isItem ? def.plug?.plugCategoryIdentifier || null : null,
        rank,
        ...(classify(tbl, def) || [null, null]),
      );
      if (row.id !== undefined && !skipRefSources.has(tbl)) collectRefs(def, tblIndex.get(tbl), Number(id));
    }
    insTable.run(tbl, total, named);
  }
  cat.prepare(`INSERT INTO meta VALUES ('version', ?), ('locale', ?), ('builtAt', ?), ('roots', ?)`)
    .run(version, config.locale, new Date().toISOString(), JSON.stringify(roots));
  cat.exec('COMMIT');
  cat.exec(`
    CREATE INDEX idx_id ON catalog(id);
    CREATE INDEX idx_tbl_name ON catalog(tbl, name_lc);
    CREATE INDEX idx_items ON catalog(tbl, item_type, base_key);
    CREATE INDEX idx_base ON catalog(tbl, base_key);
    CREATE INDEX idx_sec ON catalog(sec, sec_tab, base_key);
    CREATE INDEX idx_item_cats_id ON item_cats(id);
    CREATE INDEX idx_kw_id ON kw(id);
  `);
  cat.exec('ANALYZE');
  cat.close();
  world.close();
}

/**
 * Controlla la versione del manifest e, se serve, scarica il database SQLite
 * della lingua configurata e ricostruisce il catalogo.
 * Restituisce il puntatore ai file correnti.
 */
// Legge una risposta a pezzi, riferendo quanti byte sono arrivati su quanti attesi.
async function readWithProgress(res, onProgress) {
  const total = Number(res.headers.get('content-length')) || 0;
  const chunks = [];
  let got = 0;
  for await (const chunk of res.body) {
    chunks.push(chunk);
    got += chunk.length;
    onProgress(got, total);
  }
  return Buffer.concat(chunks);
}

// onPhase(fase, dettagli) racconta a che punto è l'aggiornamento: check, download, extract, catalog.
export async function ensureManifest({ force = false, rebuild = false, log = console.log, onPhase = () => {} } = {}) {
  fs.mkdirSync(config.dataDir, { recursive: true });
  const current = readPointer();
  onPhase('check');
  const remote = await getRemoteManifest();
  const worldUrl = remote.mobileWorldContentPaths[config.locale];
  if (!worldUrl) throw new Error(`Lingua "${config.locale}" non disponibile nel manifest`);

  if (!force && !rebuild && current && current.version === remote.version && current.worldUrl === worldUrl
      && fs.existsSync(current.world) && fs.existsSync(current.catalog)) {
    return { pointer: current, updated: false };
  }

  const tag = path.basename(worldUrl).replace(/\W+/g, '_').replace(/_content$/, '');
  const base = (kind) => path.join(config.dataDir, `${kind}_${config.locale}_${tag}.sqlite`);
  // Su Windows un file aperto non si può sovrascrivere né cancellare, e il server tiene aperti quelli in uso.
  // Se il nome è già preso, il file nuovo ne prende uno suo; il vecchio lo toglie cleanupOld dopo la chiusura.
  const fresh = (p) => fs.existsSync(p) ? p.replace(/\.sqlite$/, `_${Date.now().toString(36)}.sqlite`) : p;

  // Il database già scaricato per questo stesso file di Bungie, se c'è (anche con un nome "fresco").
  let worldPath = current?.worldUrl === worldUrl && fs.existsSync(current.world) ? current.world
    : fs.existsSync(base('world')) ? base('world') : null;
  const catalogPath = fresh(base('catalog'));

  if (force || !worldPath) {
    worldPath = fresh(base('world'));
    log(`Scarico il manifest ${remote.version} (${config.locale})…`);
    onPhase('download', { got: 0, total: 0 });
    const res = await bungieFetch(worldUrl);
    const zipped = await readWithProgress(res, (got, total) => onPhase('download', { got, total }));
    log(`  scaricati ${(zipped.length / 1e6).toFixed(1)} MB, estraggo…`);
    onPhase('extract');
    const { data } = extractFirstEntry(zipped);
    fs.writeFileSync(worldPath + '.tmp', data);
    fs.renameSync(worldPath + '.tmp', worldPath);
  }

  log('Costruisco il catalogo…');
  onPhase('catalog');
  // Il catalogo si costruisce in modo sincrono: lascia al server un giro per rispondere con la nuova fase.
  await new Promise(r => setTimeout(r, 50));
  const t0 = Date.now();
  buildCatalog(worldPath, catalogPath + '.tmp', remote.version, await getRoots());
  fs.renameSync(catalogPath + '.tmp', catalogPath);
  log(`  catalogo pronto in ${((Date.now() - t0) / 1000).toFixed(1)} s`);

  const pointer = { version: remote.version, locale: config.locale, worldUrl, world: worldPath, catalog: catalogPath, updatedAt: new Date().toISOString() };
  fs.writeFileSync(pointerFile(), JSON.stringify(pointer, null, 2));
  return { pointer, updated: true, previous: current };
}

// Rimuove i file di versioni precedenti (da chiamare dopo aver chiuso i vecchi handle).
export function cleanupOld(pointer) {
  for (const f of fs.readdirSync(config.dataDir)) {
    const full = path.join(config.dataDir, f);
    if (/^(world|catalog)_/.test(f) && full !== pointer.world && full !== pointer.catalog && f.includes(`_${config.locale}_`)) {
      try { fs.rmSync(full); } catch { /* file ancora in uso: verrà rimosso al prossimo avvio */ }
    }
  }
}
