import { DatabaseSync } from 'node:sqlite';
import { SECTIONS, TREES, sectionForItem } from './sections.js';
import { KEYWORDS } from './keywords.js';
import { MARKED, sayWhen } from '../public/keyword-marks.js';
import { buildMarks, keywordText } from './marks.js';
import { clarityVersion } from './clarity.js';
import { englishExact, englishPartial, englishName } from './english.js';

const KW_BY_ID = new Map(KEYWORDS.map(k => [k.id, k]));
// Gruppi della pagina di una parola chiave, dalla sezione o dalla categoria del plug.
const KW_GROUPS = [
  ['sottoclassi', 'Sottoclassi'], ['armi', 'Armi esotiche'], ['armature', 'Armature esotiche'],
  ['perk', 'Perk delle armi'], ['mod', 'Mod per armature'], ['artefatto', 'Artefatto stagionale'], ['altro', 'Altro'],
];
const kwGroup = (r) => r.sec === 'sottoclassi' ? 'sottoclassi'
  : r.item_type === 3 ? 'armi' : r.item_type === 2 ? 'armature'
  : /^(intrinsics|deprecated)$/.test(r.plug_cat || '') ? null // i perk intrinseci compaiono già con la loro esotica
  : /^(frames|origins|catalysts|barrels|magazines)/.test(r.plug_cat || '') ? 'perk'
  : /^enhancements\./.test(r.plug_cat || '') ? 'mod'
  : r.plug_cat === 'artifact_perks' ? 'artefatto' : 'altro';

const ITEM_TBL = 'DestinyInventoryItemDefinition';
const pick = (id) => { const k = KW_BY_ID.get(id); return { id: k.id, label: k.label, element: k.element, roles: [] }; };
const MAX_PLUGS = 120;

// Chiavi del manifest che puntano sempre a una tabella precisa.
const KEY_TABLE = {
  itemHash: ITEM_TBL, plugItemHash: ITEM_TBL, singleInitialItemHash: ITEM_TBL, previewItemOverrideHash: ITEM_TBL,
  loreHash: 'DestinyLoreDefinition', collectibleHash: 'DestinyCollectibleDefinition',
  statHash: 'DestinyStatDefinition', statTypeHash: 'DestinyStatDefinition', statGroupHash: 'DestinyStatGroupDefinition',
  perkHash: 'DestinySandboxPerkDefinition', activityHash: 'DestinyActivityDefinition',
  activityModeHash: 'DestinyActivityModeDefinition', activityModeHashes: 'DestinyActivityModeDefinition',
  activityTypeHash: 'DestinyActivityTypeDefinition', objectiveHash: 'DestinyObjectiveDefinition', objectiveHashes: 'DestinyObjectiveDefinition',
  recordHash: 'DestinyRecordDefinition', presentationNodeHash: 'DestinyPresentationNodeDefinition',
  vendorHash: 'DestinyVendorDefinition', destinationHash: 'DestinyDestinationDefinition', placeHash: 'DestinyPlaceDefinition',
  progressionHash: 'DestinyProgressionDefinition', seasonHash: 'DestinySeasonDefinition', seasonPassHash: 'DestinySeasonPassDefinition',
  damageTypeHash: 'DestinyDamageTypeDefinition', damageTypeHashes: 'DestinyDamageTypeDefinition', defaultDamageTypeHash: 'DestinyDamageTypeDefinition',
  socketCategoryHash: 'DestinySocketCategoryDefinition', socketTypeHash: 'DestinySocketTypeDefinition',
  reusablePlugSetHash: 'DestinyPlugSetDefinition', randomizedPlugSetHash: 'DestinyPlugSetDefinition',
  itemCategoryHashes: 'DestinyItemCategoryDefinition', activityModifierHash: 'DestinyActivityModifierDefinition',
  breakerTypeHash: 'DestinyBreakerTypeDefinition', traitHashes: 'DestinyTraitDefinition', factionHash: 'DestinyFactionDefinition',
  classHash: 'DestinyClassDefinition', bucketTypeHash: 'DestinyInventoryBucketDefinition', equipmentSlotTypeHash: 'DestinyEquipmentSlotDefinition',
};

// Ordine di visualizzazione dei gruppi "dove compare".
const GROUP_ORDER = ['DestinyVendorDefinition', 'DestinyActivityDefinition', 'DestinyCollectibleDefinition', 'DestinyRecordDefinition',
  'DestinyInventoryItemDefinition', 'DestinyPresentationNodeDefinition', 'DestinyMilestoneDefinition', 'DestinyPlugSetDefinition'];

// Accesso in sola lettura al database "world" (JSON completi) e al catalogo (indice di ricerca).
/**
 * Le statistiche che un plug dà davvero. Molti frammenti hanno i punti segnati come condizionali, ma valgono sempre: il testo li riporta
 * come per gli altri ("+10 salute ▲"). Quelli con −10 a tre statistiche ne toccano una sola, quella che distingueva la classe
 * (Titano Salute, Cacciatore Armi, Stregone Classe): dato storico, da ricontrollare in gioco.
 */
export function activeStats(def, classType) {
  const all = def?.investmentStats || [], fragment = /^Frammento/.test(def?.itemTypeDisplayName || '');
  const soft = fragment ? all.filter(s => s.isConditionallyActive && s.value) : [];
  const only = soft.length === 3 ? [392767087, 2996146975, 1943323491][classType] : null;
  return all.filter(s => !s.isConditionallyActive || (soft.includes(s) && (!only || (s.statTypeHash >>> 0) === only)));
}

export class Store {
  constructor(pointer) {
    this.pointer = pointer;
    this.world = new DatabaseSync(pointer.world, { readOnly: true });
    this.cat = new DatabaseSync(pointer.catalog, { readOnly: true });
    this.tableSet = new Set(this.cat.prepare('SELECT name FROM tables').all().map(r => r.name));
    this.keyColumn = {};
    for (const t of this.tableSet) {
      const cols = this.world.prepare(`PRAGMA table_info("${t}")`).all().map(c => c.name);
      this.keyColumn[t] = cols.includes('id') ? 'id' : 'key';
    }
    this.defCache = new Map();
    this.maxDefs = 5000;
    this.entryCache = new Map();
    this.hasRefs = !!this.cat.prepare(`SELECT 1 FROM sqlite_master WHERE name = 'refs'`).get();
    if (this.hasRefs) {
      this.tblByIdx = Object.fromEntries(this.cat.prepare('SELECT i, name FROM tblnames').all().map(r => [r.i, r.name]));
      this.idxByTbl = Object.fromEntries(Object.entries(this.tblByIdx).map(([i, n]) => [n, Number(i)]));
      this.keyByIdx = Object.fromEntries(this.cat.prepare('SELECT i, name FROM keynames').all().map(r => [r.i, r.name]));
      this.idxByKey = Object.fromEntries(Object.entries(this.keyByIdx).map(([i, n]) => [n, Number(i)]));
    }
  }

  /**
   * Indice inverso: quali definizioni citano questo hash, raggruppate per tabella.
   * Le chiavi con un tipo noto (es. loreHash → Lore) vengono scartate se non corrispondono
   * alla tabella richiesta, perché lo stesso hash può esistere in tabelle diverse.
   */
  usedBy(tbl, id, { limit = 60, all = false } = {}) {
    if (!this.hasRefs) return { groups: [], rollsOn: null };
    const dst = Number(id) >>> 0;
    const counts = this.cat.prepare('SELECT src_tbl, key, COUNT(*) AS n FROM refs WHERE dst = ? GROUP BY src_tbl, key').all(dst);
    const bySrc = new Map();
    for (const c of counts) {
      const key = this.keyByIdx[c.key];
      const expected = KEY_TABLE[key];
      if (expected && expected !== tbl) continue;
      const g = bySrc.get(c.src_tbl) || { keys: [], keyIdx: [] };
      g.keys.push({ key, n: c.n }); g.keyIdx.push(c.key);
      bySrc.set(c.src_tbl, g);
    }
    const named = all ? '' : "AND c.name <> '' AND c.redacted = 0";
    const groups = [];
    for (const [srcIdx, g] of bySrc) {
      const srcTbl = this.tblByIdx[srcIdx];
      const ph = g.keyIdx.map(() => '?').join(',');
      const from = `FROM refs r JOIN catalog c ON c.tbl = ? AND c.id = CAST(r.src_id AS TEXT)
        WHERE r.dst = ? AND r.src_tbl = ? AND r.key IN (${ph}) ${named}`;
      const args = [srcTbl, dst, srcIdx, ...g.keyIdx];
      const total = this.cat.prepare(`SELECT COUNT(DISTINCT r.src_id) AS n ${from}`).get(...args).n;
      if (!total) continue;
      const rows = this.cat.prepare(`SELECT DISTINCT c.tbl, c.id, c.name, c.icon, c.type_name, c.tier_name, c.tier_type ${from}
        ORDER BY c.tier_type DESC, c.name_lc LIMIT ?`).all(...args, limit);
      groups.push({ tbl: srcTbl, keys: g.keys.map(k => k.key), total, rows });
    }
    groups.sort((a, b) => (GROUP_ORDER.indexOf(a.tbl) + 1 || 99) - (GROUP_ORDER.indexOf(b.tbl) + 1 || 99) || b.total - a.total);
    return { groups, rollsOn: tbl === ITEM_TBL ? this.rollsOn(dst, limit, named) : null };
  }

  // Per un plug (perk, mod, ornamento…): su quali oggetti può comparire tramite i set di plug.
  rollsOn(dst, limit, named) {
    const ps = this.idxByTbl.DestinyPlugSetDefinition, it = this.idxByTbl[ITEM_TBL];
    const plugKey = this.idxByKey.plugItemHash;
    const rnd = this.idxByKey.randomizedPlugSetHash, reu = this.idxByKey.reusablePlugSetHash;
    if (ps === undefined || plugKey === undefined) return null;
    const sets = this.cat.prepare('SELECT src_id FROM refs WHERE dst = ? AND src_tbl = ? AND key = ?').all(dst, ps, plugKey).map(r => r.src_id);
    if (!sets.length) return null;
    const keys = [rnd, reu].filter(k => k !== undefined);
    const from = `FROM refs r JOIN catalog c ON c.tbl = '${ITEM_TBL}' AND c.id = CAST(r.src_id AS TEXT)
      WHERE r.dst IN (${sets.map(() => '?').join(',')}) AND r.src_tbl = ? AND r.key IN (${keys.map(() => '?').join(',')}) ${named}`;
    const args = [...sets, it, ...keys];
    const total = this.cat.prepare(`SELECT COUNT(DISTINCT r.src_id) AS n ${from}`).get(...args).n;
    if (!total) return null;
    const rows = this.cat.prepare(`SELECT c.tbl, c.id, c.name, c.icon, c.type_name, c.tier_name, c.tier_type,
        MAX(r.key = ${rnd ?? -1}) AS random ${from} GROUP BY c.id ORDER BY c.tier_type DESC, c.name_lc LIMIT ?`).all(...args, limit);
    return { total, rows, plugSets: sets.length };
  }

  close() { this.world.close(); this.cat.close(); }

  meta() {
    const m = Object.fromEntries(this.cat.prepare('SELECT key, value FROM meta').all().map(r => [r.key, r.value]));
    const totals = this.cat.prepare('SELECT SUM(total) AS total, COUNT(*) AS tables FROM tables').get();
    return { ...m, ...totals };
  }

  tables() { return this.cat.prepare('SELECT name, total, named FROM tables ORDER BY name').all(); }

  hasTable(t) { return this.tableSet.has(t); }

  getDef(tbl, id) {
    if (!this.hasTable(tbl)) return null;
    const ck = tbl + ':' + id;
    if (this.defCache.has(ck)) return this.defCache.get(ck);
    const col = this.keyColumn[tbl];
    const key = col === 'id' ? (Number(id) | 0) : String(id);
    const row = this.world.prepare(`SELECT json FROM "${tbl}" WHERE ${col} = ?`).get(key);
    const def = row ? JSON.parse(typeof row.json === 'string' ? row.json : Buffer.from(row.json).toString('utf8')) : null;
    if (this.defCache.size > this.maxDefs) this.defCache.clear();
    this.defCache.set(ck, def);
    return def;
  }

  entry(tbl, id) {
    // Un profilo chiede migliaia di voci, quasi sempre le stesse. Se ne dà una copia, così chi la riceve può cambiarla.
    const ck = tbl + ':' + id;
    let row = this.entryCache.get(ck);
    if (row === undefined) {
      this.entryQuery ||= this.cat.prepare('SELECT tbl, id, name, description, icon, type_name, tier_name, tier_type, item_type, plug_cat FROM catalog WHERE tbl = ? AND id = ?');
      row = this.entryQuery.get(tbl, String(id)) || null;
      if (this.entryCache.size > 20000) this.entryCache.clear();
      this.entryCache.set(ck, row);
    }
    return row ? { ...row } : undefined;
  }

  lookup(id) {
    return this.cat.prepare('SELECT tbl, id, name, description, icon, type_name FROM catalog WHERE id = ?').all(String(id));
  }

  // Cerca per nome italiano. Un nome inglese completo vale quanto quello italiano; se non c'è niente, basta anche una parte.
  search(p) {
    if (!p.q || /^\d+$/.test(p.q.trim())) return this.searchNames(p);
    let keys = englishExact(p.q), res = this.searchNames(p, keys, keys);
    if (!res.total) {
      const part = englishPartial(p.q);
      ({ keys } = part);
      if (keys.length) res = this.searchNames(p, keys, part.first, true);
    }
    const matched = new Set(keys);
    for (const r of res.rows) if (matched.has(`${r.tbl}/${r.id}`)) r.name_en = englishName(r.tbl, r.id);
    return res;
  }

  // english: voci ("tabella/id") trovate con il nome inglese; best quelle da mettere in cima; only: cerca soltanto tra quelle.
  searchNames(p, english = [], best = [], only = false) {
    const IN = '(tbl, id) IN (SELECT value ->> 0, value ->> 1 FROM json_each(?))', pack = (keys) => JSON.stringify(keys.map(k => k.split('/')));
    const where = [], args = [];
    if (p.tbl && !p.sec) { where.push('tbl = ?'); args.push(p.tbl); } // la sezione implica già la tabella (e usa il suo indice)
    if (p.q) {
      const q = p.q.trim();
      if (/^\d+$/.test(q)) { where.push('(id = ? OR name_lc LIKE ?)'); args.push(q, `%${q}%`); }
      else if (only) { where.push(IN); args.push(pack(english)); }
      else {
        const words = q.toLowerCase().split(/\s+/), all = words.map(() => 'name_lc LIKE ?').join(' AND ');
        args.push(...words.map(w => `%${w}%`));
        if (english.length) args.push(pack(english));
        where.push(english.length ? `((${all}) OR ${IN})` : all);
      }
    }
    if (!p.all) where.push("name <> '' AND redacted = 0");
    const intFilters = { itemType: 'item_type', subType: 'item_sub_type', tier: 'tier_type', cls: 'class_type', dmg: 'damage_type_hash' };
    for (const [k, col] of Object.entries(intFilters)) {
      if (p[k] !== undefined && p[k] !== '') { where.push(`${col} = ?`); args.push(Number(p[k])); }
    }
    if (p.typeName) { where.push('type_name = ?'); args.push(p.typeName); }
    if (p.sec) { where.push('sec = ?'); args.push(p.sec); }
    if (p.secTab) { where.push('sec_tab = ?'); args.push(p.secTab); }
    if (p.only) { where.push('id IN (SELECT value FROM json_each(?))'); args.push(p.only); }

    const w = where.length ? 'WHERE ' + where.join(' AND ') : '';
    const sorts = {
      name: 'name_lc COLLATE NOCASE, id',
      tier: 'tier_type DESC, name_lc, id',
      type: 'type_name, name_lc, id',
      index: 'sort_index, id',
      relevance: p.q ? `CASE WHEN name_lc = ? OR ${IN} THEN 0 WHEN name_lc LIKE ? THEN 1 ELSE 2 END, tbl <> 'DestinyInventoryItemDefinition', length(name), name_lc` : 'name_lc, id',
    };
    let order = sorts[p.sort] || sorts.relevance;
    const orderArgs = (order === sorts.relevance && p.q) ? [p.q.toLowerCase(), pack(best), `${p.q.toLowerCase()}%`] : [];
    const limit = Math.min(Number(p.limit) || 60, 500);
    const offset = Number(p.offset) || 0;
    const cols = 'tbl, id, name, description, icon, type_name, tier_name, tier_type, item_type, class_type, damage_type_hash, base_name, image, sec';
    if (p.dedupe) {
      // Una sola voce per gruppo di versioni (stesso nome/tipo/rarità), scegliendo la principale. Chi non ha un gruppo vale da solo.
      const total = this.cat.prepare(`SELECT COUNT(DISTINCT COALESCE(base_key, tbl || id)) AS n FROM catalog ${w}`).get(...args).n;
      const rows = this.cat.prepare(
        `SELECT ${cols}, variants FROM (
           SELECT *, ROW_NUMBER() OVER (PARTITION BY COALESCE(base_key, tbl || id) ORDER BY rank DESC, id) AS rn,
                  COUNT(*) OVER (PARTITION BY COALESCE(base_key, tbl || id)) AS variants
           FROM catalog ${w}) WHERE rn = 1 ORDER BY ${order} LIMIT ? OFFSET ?`
      ).all(...args, ...orderArgs, limit, offset);
      return { total, rows };
    }
    const total = this.cat.prepare(`SELECT COUNT(*) AS n FROM catalog ${w}`).get(...args).n;
    const rows = this.cat.prepare(`SELECT ${cols} FROM catalog ${w} ORDER BY ${order} LIMIT ? OFFSET ?`)
      .all(...args, ...orderArgs, limit, offset);
    return { total, rows };
  }

  sections() {
    const strip = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, {
      ...v, tabs: v.tabs.map(t => ({ id: t.id, label: t.label, all: t.all, under: t.under, root: t.root ? this.roots()[t.root] : undefined })),
    }]));
    const counts = {};
    for (const [id, sec] of Object.entries(SECTIONS)) {
      counts[id] = this.cat.prepare(`SELECT COUNT(DISTINCT base_key) AS n FROM catalog WHERE sec = ? AND name <> '' AND redacted = 0`).get(id).n;
    }
    return { sections: strip(SECTIONS), trees: strip(TREES), counts };
  }

  roots() {
    if (!this._roots) {
      const r = this.cat.prepare("SELECT value FROM meta WHERE key = 'roots'").get();
      this._roots = r ? JSON.parse(r.value) : {};
    }
    return this._roots;
  }

  // Elenco di una sezione (es. Armi › Schemi) con i filtri disponibili.
  // mine (chi ha fatto l'accesso): { ok, no } sono gli hash sbloccati e mancanti, in JSON. p.mostra sceglie quali elencare,
  // e "own" dice quanti sono gli uni e gli altri con gli stessi filtri.
  section(secId, p, mine = null) {
    const sec = SECTIONS[secId];
    if (!sec) return null;
    const tab = sec.tabs.find(t => t.id === p.tab) || sec.tabs[0];
    const secTab = tab.all ? '' : tab.id;
    const query = { ...p, only: null, tbl: sec.tbl, sec: secId, secTab, dedupe: sec.dedupe && !p.variants, sort: p.sort || sec.sort };
    const data = this.search({ ...query, only: mine?.[p.mostra] });
    if (mine) {
      const count = (only) => this.search({ ...query, only, limit: 1, offset: 0 }).total;
      data.own = { all: mine[p.mostra] ? count(null) : data.total, ok: count(mine.ok), no: count(mine.no) };
    }
    return { ...data, tab: tab.id, facets: this.facetsFor(secId, secTab, !!p.all) };
  }

  // Dove si ottiene, dal collezionabile. L'avviso sulle caratteristiche casuali sta nello stesso campo, ma non dice dove.
  whereFrom(collectible) {
    const s = ((collectible && this.getDef('DestinyCollectibleDefinition', collectible >>> 0)?.sourceString) || '').replace(/^Fonte:\s*/i, '').trim();
    return /^Caratteristiche casuali/i.test(s) ? '' : s.charAt(0).toLocaleUpperCase('it') + s.slice(1);
  }

  // Voci di una sezione raggruppate per nome, con ciò che serve a sapere se un giocatore le ha sbloccate.
  collectionIndex(secId) {
    if (!this.collectionCache) this.collectionCache = new Map();
    if (!this.collectionCache.has(secId)) {
      const groups = new Map(), texts = new Map(); // le stesse fonti tornano centinaia di volte: in memoria una copia sola
      const from = (c) => { const s = this.whereFrom(c); if (!texts.has(s)) texts.set(s, s); return texts.get(s); };
      for (const r of this.cat.prepare('SELECT tbl, id, base_key, sec_tab, type_name, damage_type_hash, class_type FROM catalog WHERE sec = ?').all(secId)) {
        const d = this.getDef(r.tbl, r.id), key = r.base_key || r.id;
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push({ id: String(r.id), collectible: d?.collectibleHash ? String(d.collectibleHash >>> 0) : null, from: d?.collectibleHash ? from(d.collectibleHash) : '', tab: r.sec_tab, type: r.type_name, dmg: r.damage_type_hash, cls: r.class_type,
          universal: secId === 'sottoclassi' || !!d?.plug?.plugCategoryIdentifier?.startsWith('armor_skins_') });
      }
      this.collectionCache.set(secId, [...groups.values()]);
    }
    return this.collectionCache.get(secId);
  }

  facetsFor(secId, secTab, all) {
    // I valori dei filtri non dipendono dalla ricerca: si calcolano una volta per scheda.
    const ck = `${secId}|${secTab}|${all}`;
    if (!this.facetCache) this.facetCache = new Map();
    if (!this.facetCache.has(ck)) this.facetCache.set(ck, this.computeFacets(secId, secTab, all));
    return this.facetCache.get(ck);
  }

  computeFacets(secId, secTab, all) {
    const w = `WHERE sec = ?${secTab ? ' AND sec_tab = ?' : ''}${all ? '' : " AND name <> '' AND redacted = 0"}`;
    const a = secTab ? [secId, secTab] : [secId];
    const q = (sel) => this.cat.prepare(`SELECT ${sel} AS v, COUNT(DISTINCT base_key) AS n FROM catalog ${w} GROUP BY v HAVING v IS NOT NULL AND v <> '' ORDER BY n DESC`).all(...a);
    const tiers = this.cat.prepare(`SELECT tier_type AS v, MAX(tier_name) AS label, COUNT(DISTINCT base_key) AS n FROM catalog ${w} GROUP BY tier_type HAVING v IS NOT NULL ORDER BY v DESC`).all(...a);
    const dmg = q('damage_type_hash').map(r => ({ ...r, ...(this.entry('DestinyDamageTypeDefinition', r.v) || {}) }));
    return { typeNames: q('type_name'), tiers, classes: q('class_type'), damageTypes: dmg.filter(d => d.v !== 0) };
  }

  hasKeywords() {
    if (this._hasKw === undefined) this._hasKw = !!this.cat.prepare("SELECT 1 FROM sqlite_master WHERE name = 'kw'").get();
    return this._hasKw;
  }

  // La marcatura verificata (server/marks.js), rifatta quando cambia Clarity. drop: coppie voce|parola decise a mano.
  _markSet() {
    if (!this._marks || this._marks.version !== clarityVersion()) this._marks = buildMarks(this);
    return this._marks;
  }
  /** Le righe di una parola chiave: ruolo, prova, fonte, stato. */
  marks(kw) { return this._markSet().rows.filter(r => r.parola === kw); }
  keywordText(id) { return keywordText(this, id); }
  // Le righe del catalogo ancora valide: le parole verificate vengono dalla marcatura.
  _oldKw(id, kw) { return !MARKED.includes(kw) && !this._markSet().drop.has(`${id}|${kw}`); }

  // Elenco delle parole chiave con quante voci (una per gruppo di versioni) le citano.
  keywords() {
    const counts = new Map(this.hasKeywords() ? this.cat.prepare(
      `SELECT k.kw, COUNT(DISTINCT c.base_key) AS n FROM kw k JOIN catalog c ON c.tbl = '${ITEM_TBL}' AND c.id = k.id GROUP BY k.kw`).all().map(r => [r.kw, r.n]) : []);
    for (const kw of MARKED) if (this.hasKeywords()) counts.set(kw, new Set(this._kwRows(kw).map(r => r.base_key)).size);
    return KEYWORDS.map(k => ({ id: k.id, label: k.label, element: k.element, count: counts.get(k.id) || 0 }));
  }

  // Le voci di una parola chiave con il loro ruolo e, dove c'è, la prova.
  _kwRows(id) {
    const cols = 'c.tbl, c.id, c.name, c.icon, c.type_name, c.tier_name, c.tier_type, c.item_type, c.plug_cat, c.sec, c.base_key, c.rank';
    const old = this.cat.prepare(`SELECT ${cols}, k.role FROM kw k JOIN catalog c ON c.tbl = '${ITEM_TBL}' AND c.id = k.id WHERE k.kw = ? ORDER BY c.name LIKE 'Riadattamento%', c.rank DESC`).all(id).filter(r => this._oldKw(r.id, id));
    const one = this.cat.prepare(`SELECT ${cols} FROM catalog c WHERE c.tbl = '${ITEM_TBL}' AND c.id = ? AND c.redacted = 0`), out = [];
    for (const [iid, l] of this._markSet().byId) for (const r of l) if (r.parola === id && r.stato === 'confermato') { const c = one.get(String(iid)); if (c) out.push({ ...c, role: r.ruolo, prova: r.prova, fonte: r.fonte, condizione: r.condizione }); }
    return [...old, ...out.sort((a, b) => /^riadattamento/i.test(a.name) - /^riadattamento/i.test(b.name) || b.rank - a.rank)];
  }

  // Una parola chiave: cosa la genera e cosa ne approfitta, divisi per gruppo (sottoclassi, esotiche, perk, mod…).
  keyword(id) {
    const k = KW_BY_ID.get(id);
    if (!k) return null;
    const rows = this.hasKeywords() ? this._kwRows(id) : [];
    const out = { id: k.id, label: k.label, element: k.element, genera: [], sfrutta: [] };
    for (const role of ['genera', 'sfrutta']) {
      const seen = new Set(), groups = new Map();
      for (const r of rows) {
        const g = kwGroup(r);
        // Una voce per nome nel gruppo: perk base e migliorato, ristampe e riadattamenti si vedono nella scheda.
        const key = g + '|' + r.name.toLowerCase().replace(/^riadattamento\s+/, '');
        if (r.role !== role || !g || seen.has(key)) continue;
        seen.add(key);
        if (!groups.has(g)) groups.set(g, []);
        const { base_key, rank, role: _, plug_cat, sec, ...e } = r;
        groups.get(g).push(e);
      }
      out[role] = KW_GROUPS.filter(([g]) => groups.has(g)).map(([g, label]) => ({ id: g, label, rows: groups.get(g).sort((a, b) => a.name.localeCompare(b.name)) }));
    }
    return out;
  }

  // Parole chiave di una voce, per i collegamenti nella sua scheda.
  // full: anche le parole viste ma senza un ruolo certo (roles vuoto), perché il builder non le rilegga da capo a modo suo.
  keywordsFor(id, full = false) {
    if (!this.hasKeywords()) return [];
    const rows = this.cat.prepare('SELECT kw, role FROM kw WHERE id = ?').all(String(id)).filter(r => this._oldKw(id, r.kw));
    const by = new Map();
    for (const r of rows) {
      const k = KW_BY_ID.get(r.kw);
      if (!k) continue;
      if (!by.has(k.id)) by.set(k.id, { id: k.id, label: k.label, element: k.element, roles: [] });
      by.get(k.id).roles.push(r.role);
    }
    const marks = this._markSet().byId.get(String(id)) || [];
    const seen = new Map(), said = new Map();
    if (full) for (const kw of MARKED) by.set(kw, { ...pick(kw), marked: true });
    for (const r of marks) {
      if (r.stato !== 'confermato') continue;
      if (!by.has(r.parola)) by.set(r.parola, pick(r.parola));
      const k = by.get(r.parola);
      k.marked = true;
      if (!k.roles.includes(r.ruolo)) k.roles.push(r.ruolo);
      (k.proof ||= {})[r.ruolo] ||= { text: r.prova, src: r.fonte };
      // Se lo stesso ruolo viene da più perk, basta che uno sia senza condizioni.
      const w = seen.get(r.parola + r.ruolo), t = sayWhen(r.serve, r.condizione), was = said.get(r.parola + r.ruolo);
      said.set(r.parola + r.ruolo, was === undefined || was === t ? t : w.length && r.serve?.length ? was : ''); seen.set(r.parola + r.ruolo, !w ? r.serve || [] : w.length && r.serve?.length ? w : []);
    }
    for (const k of by.values()) for (const r of k.roles) { const need = seen.get(k.id + r); if (need?.length) (k.when ||= {})[r] = need; const t = !full && said.get(k.id + r); if (t) (k.cond ||= {})[r] = t; }
    return [...by.values()];
  }

  // Le parole che un'arma può avere con i perk giusti: quelle dei perk possibili, con il loro nome. Non sono dell'arma finché non escono.
  possibleKeywords(def) {
    const by = new Map();
    for (const s of def.sockets?.socketEntries || []) for (const p of this.getDef('DestinyPlugSetDefinition', s.randomizedPlugSetHash)?.reusablePlugItems || []) for (const k of this.keywordsFor(p.plugItemHash >>> 0)) {
      if (!by.has(k.id)) by.set(k.id, { id: k.id, label: k.label, element: k.element, roles: [], possible: true, via: [] });
      const o = by.get(k.id), name = this.entry(ITEM_TBL, p.plugItemHash >>> 0)?.name;
      for (const r of k.roles) { const t = k.cond?.[r] || ''; o.cond ||= {}; o.cond[r] = !o.roles.includes(r) || o.cond[r] === t ? t : ''; if (!o.roles.includes(r)) o.roles.push(r); } // la condizione resta solo se è la stessa per tutti i perk
      if (name && !o.via.includes(name)) o.via.push(name);
    }
    return [...by.values()];
  }

  // Altre versioni con lo stesso nome/tipo (ristampe, difficoltà di un'attività…).
  variants(tbl, id) {
    const me = this.cat.prepare('SELECT base_key FROM catalog WHERE tbl = ? AND id = ?').get(tbl, String(id));
    if (!me?.base_key) return [];
    return this.cat.prepare(`SELECT tbl, id, name, icon, type_name, tier_name, tier_type, image, redacted FROM catalog
      WHERE tbl = ? AND base_key = ? AND id <> ? ORDER BY redacted, rank DESC LIMIT 100`).all(tbl, me.base_key, String(id));
  }

  // Risale l'albero dei nodi di presentazione fino a una radice nota.
  crumbs(def) {
    const rootSet = new Set(Object.values(this.roots()).map(Number));
    const out = [];
    let parent = def.parentNodeHashes?.[0];
    for (let i = 0; parent && i < 10; i++) {
      const n = this.getDef('DestinyPresentationNodeDefinition', parent);
      if (!n) break;
      out.unshift({ hash: String(parent >>> 0), name: n.displayProperties?.name || '' });
      if (rootSet.has(parent >>> 0)) break;
      parent = n.parentNodeHashes?.[0];
    }
    return out;
  }

  // Un nodo dell'albero (Trionfi, Titoli, Collezioni, Distintivi, Lore…) con i suoi figli.
  node(hash) {
    const PN = 'DestinyPresentationNodeDefinition';
    const n = this.getDef(PN, hash);
    if (!n) return null;
    const ch = n.children || {};
    const dp = (d) => d?.displayProperties || {};
    // Riassunto di un nodo figlio; con depth > 0 include anche i suoi figli (per il menu laterale).
    const summarize = (h, depth) => {
      const d = this.getDef(PN, h);
      if (!d || d.redacted || !dp(d).name) return null;
      const k = d.children || {};
      const out = { hash: String(h >>> 0), name: dp(d).name, description: dp(d).description, icon: dp(d).icon,
        count: (k.records?.length || 0) + (k.collectibles?.length || 0) + (k.presentationNodes?.length || 0) + (k.metrics?.length || 0) + (k.craftables?.length || 0),
        leaf: !(k.presentationNodes?.length) };
      if (depth > 0 && !out.leaf) out.children = k.presentationNodes.map(c => summarize(c.presentationNodeHash, depth - 1)).filter(Boolean);
      return out;
    };
    const nodes = (ch.presentationNodes || []).map(c => summarize(c.presentationNodeHash, 1)).filter(Boolean);
    const records = (ch.records || []).map(r => {
      const d = this.getDef('DestinyRecordDefinition', r.recordHash);
      if (!d || d.redacted || !dp(d).name) return null;
      return { hash: String(r.recordHash >>> 0), name: dp(d).name, description: dp(d).description, icon: dp(d).icon,
        title: d.titleInfo?.hasTitle ? Object.values(d.titleInfo.titlesByGender || {})[0] : null,
        score: d.completionInfo?.ScoreValue || 0, lore: !!d.loreHash };
    }).filter(Boolean);
    const collectibles = (ch.collectibles || []).map(c => {
      const d = this.getDef('DestinyCollectibleDefinition', c.collectibleHash);
      if (!d || d.redacted || !dp(d).name) return null;
      const item = d.itemHash ? this.entry(ITEM_TBL, d.itemHash >>> 0) : null;
      return item?.name
        ? { tbl: ITEM_TBL, id: item.id, name: item.name, icon: item.icon || dp(d).icon, type_name: item.type_name, tier_name: item.tier_name, tier_type: item.tier_type, source: d.sourceString }
        : { tbl: 'DestinyCollectibleDefinition', id: String(c.collectibleHash >>> 0), name: dp(d).name, icon: dp(d).icon, source: d.sourceString };
    }).filter(Boolean);
    const plain = (tbl, list, key) => (list || []).map(x => this.entry(tbl, x[key] >>> 0)).filter(e => e?.name);
    const completion = n.completionRecordHash ? this.getDef('DestinyRecordDefinition', n.completionRecordHash) : null;
    return {
      hash: String(hash), name: dp(n).name, description: dp(n).description, icon: dp(n).icon,
      title: completion?.titleInfo?.hasTitle ? Object.values(completion.titleInfo.titlesByGender || {})[0] : null,
      crumbs: this.crumbs(n), nodes, records, collectibles,
      metrics: plain('DestinyMetricDefinition', ch.metrics, 'metricHash'),
      craftables: plain(ITEM_TBL, ch.craftables, 'craftableItemHash'),
    };
  }

  // Dettagli extra di un'attività: ricompense, modificatori, luogo.
  activity(def) {
    const items = new Map();
    for (const r of def.rewards || []) for (const ri of r.rewardItems || []) {
      const e = this.entry(ITEM_TBL, ri.itemHash >>> 0);
      if (e?.name) items.set(e.id, e);
    }
    const mods = (def.modifiers || []).map(m => this.entry('DestinyActivityModifierDefinition', m.activityModifierHash >>> 0)).filter(e => e?.name);
    return {
      rewards: [...items.values()],
      modifiers: [...new Map(mods.map(m => [m.name, m])).values()],
      destination: def.destinationHash ? this.entry('DestinyDestinationDefinition', def.destinationHash >>> 0) : null,
      place: def.placeHash ? this.entry('DestinyPlaceDefinition', def.placeHash >>> 0) : null,
      type: def.activityTypeHash ? this.entry('DestinyActivityTypeDefinition', def.activityTypeHash >>> 0) : null,
    };
  }

  // Dettagli extra di un trionfo: obiettivi, ricompense, titolo.
  record(def) {
    const objectives = (def.objectiveHashes || []).map(h => {
      const o = this.getDef('DestinyObjectiveDefinition', h);
      return o ? { hash: String(h >>> 0), text: o.progressDescription || '', value: o.completionValue } : null;
    }).filter(Boolean);
    const rewards = (def.rewardItems || []).map(r => this.entry(ITEM_TBL, r.itemHash >>> 0)).filter(e => e?.name);
    return {
      objectives, rewards, score: def.completionInfo?.ScoreValue || 0,
      title: def.titleInfo?.hasTitle ? Object.values(def.titleInfo.titlesByGender || {})[0] : null,
    };
  }

  // Valori disponibili per i filtri degli oggetti, con conteggi.
  facets(p) {
    const base = [`tbl = '${ITEM_TBL}'`, "name <> ''", 'redacted = 0'];
    const args = [];
    if (p.itemType !== undefined && p.itemType !== '') { base.push('item_type = ?'); args.push(Number(p.itemType)); }
    const w = 'WHERE ' + base.join(' AND ');
    const q = (sel) => this.cat.prepare(`SELECT ${sel} AS v, COUNT(*) AS n FROM catalog ${w} GROUP BY v HAVING v IS NOT NULL AND v <> '' ORDER BY n DESC`).all(...args);
    const tiers = this.cat.prepare(`SELECT tier_type AS v, MAX(tier_name) AS label, COUNT(*) AS n FROM catalog ${w} GROUP BY tier_type HAVING v IS NOT NULL ORDER BY v DESC`).all(...args);
    const dmg = q('damage_type_hash').map(r => ({ ...r, ...(this.entry('DestinyDamageTypeDefinition', r.v) || {}) }));
    return {
      itemTypes: this.cat.prepare(`SELECT item_type AS v, COUNT(*) AS n FROM catalog WHERE tbl = '${ITEM_TBL}' AND name <> '' AND redacted = 0 GROUP BY item_type ORDER BY n DESC`).all(),
      typeNames: q('type_name'),
      tiers,
      classes: q('class_type'),
      damageTypes: dmg.filter(d => d.v !== 0),
    };
  }

  // Trova i riferimenti (hash) dentro una definizione e li risolve in nomi/icone.
  refsFor(def) {
    const ids = new Set();
    const walk = (v, key) => {
      if (Array.isArray(v)) { for (const x of v) walk(x, key); return; }
      if (v && typeof v === 'object') {
        for (const [k, x] of Object.entries(v)) {
          if (/^\d{4,}$/.test(k)) ids.add(k);
          walk(x, k);
        }
        return;
      }
      if (typeof v === 'number' && key && /hash(es)?$/i.test(key) && v > 0) ids.add(String(v >>> 0));
    };
    walk(def);
    const refs = {};
    const list = [...ids];
    for (let i = 0; i < list.length; i += 500) {
      const chunk = list.slice(i, i + 500);
      const rows = this.cat.prepare(`SELECT tbl, id, name, icon FROM catalog WHERE id IN (${chunk.map(() => '?').join(',')})`).all(...chunk);
      for (const r of rows) (refs[r.id] ||= []).push({ tbl: r.tbl, name: r.name, icon: r.icon });
    }
    return refs;
  }

  // Vista arricchita di un oggetto: statistiche, perk/socket, lore, provenienza.
  item(id) {
    const def = this.getDef(ITEM_TBL, id);
    if (!def) return null;
    const out = { hash: String(id) };

    // Statistiche nell'ordine del gruppo di statistiche dell'oggetto.
    const raw = def.stats?.stats || {};
    const group = def.stats?.statGroupHash ? this.getDef('DestinyStatGroupDefinition', def.stats.statGroupHash) : null;
    const order = group?.scaledStats?.map(s => ({ hash: s.statHash, bar: !s.displayAsNumeric, max: s.maximumValue })) || [];
    const seen = new Set();
    out.stats = [];
    const pushStat = (hash, extra = {}) => {
      const s = raw[hash]; const st = this.entry('DestinyStatDefinition', hash >>> 0);
      if (!s || !st?.name || seen.has(hash)) return;
      seen.add(hash);
      out.stats.push({ hash: String(hash >>> 0), name: st.name, description: st.description, value: s.value, ...extra });
    };
    for (const o of order) pushStat(o.hash, { bar: o.bar, max: o.max });
    if (!order.length) for (const h of Object.keys(raw)) pushStat(Number(h), { bar: true, max: 100 });

    // Socket raggruppati per categoria (perk, mod, cosmetici…).
    const entries = def.sockets?.socketEntries || [];
    const resolvePlug = (h, canRoll) => {
      const e = this.entry(ITEM_TBL, h >>> 0);
      return e && e.name ? { hash: e.id, name: e.name, icon: e.icon, description: e.description, type: e.type_name, canRoll, pc: e.plug_cat || '', enh: e.tier_type === 3 } : null;
    };
    // Nomi delle statistiche che i plug modificano, per il calcolatore della pagina.
    const statNames = {};
    // Effetti di un plug sulle statistiche (solo quelli sempre attivi; i costi di energia non contano)
    // e, se manca, la descrizione presa dal suo perk (succede ai frammenti).
    const plugDetails = (p) => {
      const d = this.getDef(ITEM_TBL, p.hash);
      if (!d) return p;
      const stats = {};
      for (const s of activeStats(d, def.classType)) {
        if (!s.value) continue;
        const st = this.getDef('DestinyStatDefinition', s.statTypeHash);
        // Categoria 0: costi ed energia (costo frammento, capacità…), non statistiche del giocatore o dell'arma.
        if (!st?.displayProperties?.name || st.statCategory === 0) continue;
        const k = String(s.statTypeHash >>> 0);
        stats[k] = (stats[k] || 0) + s.value;
        statNames[k] = st.displayProperties.name;
      }
      if (Object.keys(stats).length) p.stats = stats;
      if (d.plug?.energyCapacity?.capacityValue) {
        p.cap = d.plug.energyCapacity.capacityValue;
        // Un aspetto si descrive con una frase d'ambiente: cosa fa davvero sta nel suo perk.
        const does = (d.perks || []).map(pk => this.getDef('DestinySandboxPerkDefinition', pk.perkHash)?.displayProperties?.description?.trim()).find(Boolean);
        if (does && does !== p.description) p.effect = does;
      }
      if (!p.description) {
        for (const pk of d.perks || []) {
          const desc = this.getDef('DestinySandboxPerkDefinition', pk.perkHash)?.displayProperties?.description;
          if (desc) { p.description = desc; break; }
        }
      }
      return p;
    };
    // Plug che non interessano a un giocatore: alloggiamenti vuoti, contatori, oggetti del vecchio crafting.
    const isJunk = (pc) => /empty|trackers|^crafting\.|generic\.weapons\.kills|frame_identifiers/.test(pc);
    // Plug a livelli (capolavoro 1…10): se ne mostra uno solo per statistica.
    const isTiered = (pc) => /masterworks\.stat\.|weapon_tiering\.plugs\.mods\.upgrades|stat_upgrades$/.test(pc);
    const isEmptyInitial = (h, se, count) => {
      if (h !== se.singleInitialItemHash || count < 2) return false;
      const d = this.getDef(ITEM_TBL, h);
      // Alloggiamento vuoto: nessun effetto sulle statistiche (i costi non contano) e nessun perk.
      return d && !(d.investmentStats || []).some(s => s.value && this.getDef('DestinyStatDefinition', s.statTypeHash)?.statCategory !== 0)
        && !(d.perks?.length);
    };
    // Armatura 3.0: le statistiche casuali (plug senza nome) si riassumono in un intervallo.
    const statRoll = (all) => {
      const vals = [];
      for (const [h, canRoll] of all) {
        const d = this.getDef(ITEM_TBL, h);
        if (d?.plug?.plugCategoryIdentifier !== 'armor_stats') return null;
        if (canRoll) vals.push((d.investmentStats || []).reduce((a, s) => a + s.value, 0));
      }
      return vals.length ? { min: Math.min(...vals), max: Math.max(...vals) } : null;
    };
    const socketPlugs = (se) => {
      const map = new Map();
      const add = (h, canRoll = true) => { if (h && !map.has(h)) map.set(h, canRoll); };
      add(se.singleInitialItemHash);
      for (const p of se.reusablePlugItems || []) add(p.plugItemHash);
      for (const psh of [se.randomizedPlugSetHash, se.reusablePlugSetHash]) {
        const ps = psh ? this.getDef('DestinyPlugSetDefinition', psh) : null;
        for (const p of ps?.reusablePlugItems || []) add(p.plugItemHash, p.currentlyCanRoll !== false);
      }
      const all = [...map.entries()];
      const roll = se.randomizedPlugSetHash ? statRoll(all) : null;
      if (roll) return { plugs: [], total: all.length, randomized: true, roll };
      const byKey = new Map();
      for (const [h, canRoll] of all) {
        const p = resolvePlug(h, canRoll);
        if (!p || isJunk(p.pc) || isEmptyInitial(h, se, all.length)) continue;
        if (isTiered(p.pc)) {
          // Tiene l'ultimo livello e mostra solo il nome della statistica ("Livello 5: gittata" → "Gittata").
          const label = p.name.replace(/^[^:]+:\s*/, '');
          byKey.set('T:' + p.pc, { ...p, name: label.charAt(0).toUpperCase() + label.slice(1), tiered: true });
        } else {
          // Perk migliorati: stesso nome, rarità più alta. Si tengono insieme alla versione base.
          const k = 'N:' + p.name, prev = byKey.get(k);
          if (!prev) byKey.set(k, p);
          else if (p.enh && !prev.enh && !prev.enhanced) prev.enhanced = p;
          else if (!p.enh && prev.enh && !prev.enhanced) { p.enhanced = prev; byKey.set(k, p); }
        }
      }
      const unique = [...byKey.values()];
      const kinds = new Set(unique.map(p => p.pc));
      const only = (pc) => kinds.size === 1 && kinds.has(pc);
      // Socket enormi (es. 700+ shader): solo un'anteprima, senza dettagli.
      const big = unique.length > 150;
      const plugs = unique.slice(0, big ? 12 : MAX_PLUGS).map(p => {
        if (!big) {
          plugDetails(p);
          if (p.enhanced) p.enhanced = (({ hash, description, stats }) => ({ hash, description, stats }))(plugDetails(p.enhanced));
        }
        const { pc, enh, ...rest } = p;
        return rest;
      });
      const out = { plugs, total: unique.length, randomized: !!se.randomizedPlugSetHash };
      // Plug montato di serie (es. canna e caricatore di un'esotica): il calcolatore parte da lì.
      const initial = plugs.find(p => p.hash === String(se.singleInitialItemHash >>> 0) && !p.tiered);
      if (initial && !big) out.initial = initial.hash;
      if (only('armor_archetypes')) out.describe = true;
      if ([...kinds].some(pc => /\.(fragments|trinkets)$/.test(pc))) out.limit = 'cap';
      return out;
    };
    const ROLL_LABELS = ['Statistica primaria', 'Statistica secondaria', 'Statistica terziaria'];
    out.sockets = (def.sockets?.socketCategories || []).map(cat => {
      const sockets = [];
      let rolls = 0;
      for (const i of cat.socketIndexes) {
        if (!entries[i]) continue;
        const s = { index: i, ...socketPlugs(entries[i]) };
        if (s.roll) { s.label = ROLL_LABELS[rolls++] || 'Statistica'; sockets.push(s); continue; }
        if (!s.plugs.length) continue;
        // Socket uguali in fila (frammenti, aspetti, mod delle armature): uno solo, "scegline N".
        const prev = sockets.at(-1), key = s.plugs.map(p => p.hash).join();
        if (prev && !prev.roll && prev.key === key) { prev.count++; prev.indexes.push(i); continue; }
        sockets.push({ ...s, key, count: 1, indexes: [i] });
      }
      return {
        category: this.entry('DestinySocketCategoryDefinition', cat.socketCategoryHash)?.name || 'Socket',
        categoryHash: String(cat.socketCategoryHash),
        sockets: sockets.map(({ key, ...s }) => s),
      };
    }).filter(c => c.sockets.length);
    out.statNames = statNames;

    // Dati per il calcolatore. Le armi mostrano statistiche "interpolate": il gioco somma i valori interni
    // (investment stats) dell'arma e dei plug, poi li converte con le tabelle del gruppo di statistiche.
    // Le statistiche dell'oggetto qui sopra non comprendono i plug, nemmeno quelli di serie.
    if (def.itemType === 3 && group?.scaledStats?.length) {
      const invest = {};
      for (const s of def.investmentStats || []) if (!s.isConditionallyActive) invest[s.statTypeHash >>> 0] = (invest[s.statTypeHash >>> 0] || 0) + s.value;
      out.calc = {
        kind: 'interp',
        stats: Object.fromEntries(out.stats.map(s => {
          const sc = group.scaledStats.find(x => (x.statHash >>> 0) === Number(s.hash));
          return [s.hash, { invest: invest[s.hash] ?? null, max: sc?.maximumValue ?? 100, points: sc?.displayInterpolation?.map(p => [p.value, p.weight]) || null }];
        })),
      };
    } else if (out.sockets.some(c => c.sockets.some(s => s.plugs.some(p => p.stats || p.cap)))) {
      out.calc = { kind: 'sum' };
    }

    // Bonus del set (armature): 2 e 4 pezzi, con gli altri pezzi del set.
    const setHash = def.equippingBlock?.equipableItemSetHash;
    const set = setHash ? this.getDef('DestinyEquipableItemSetDefinition', setHash) : null;
    if (set?.setPerks?.length) {
      out.set = {
        hash: String(setHash >>> 0),
        name: set.displayProperties?.name || '',
        perks: set.setPerks.map(p => {
          const pk = this.getDef('DestinySandboxPerkDefinition', p.sandboxPerkHash);
          return { count: p.requiredSetCount, name: pk?.displayProperties?.name || '', description: pk?.displayProperties?.description || '', icon: pk?.displayProperties?.icon || '' };
        }),
        items: (set.setItems || []).map(h => this.entry(ITEM_TBL, h >>> 0)).filter(e => e?.name && e.id !== String(id)),
      };
    }

    // Perk intrinseci (sandbox perk), es. armature esotiche.
    out.perks = (def.perks || []).map(p => this.entry('DestinySandboxPerkDefinition', p.perkHash >>> 0)).filter(p => p?.name);

    if (def.defaultDamageTypeHash) out.damageType = this.entry('DestinyDamageTypeDefinition', def.defaultDamageTypeHash);
    if (def.breakerTypeHash) out.breakerType = this.entry('DestinyBreakerTypeDefinition', def.breakerTypeHash);
    if (def.loreHash) {
      const lore = this.getDef('DestinyLoreDefinition', def.loreHash);
      if (lore) out.lore = { hash: String(def.loreHash), name: lore.displayProperties?.name, text: lore.displayProperties?.description, subtitle: lore.subtitle };
    }
    if (def.collectibleHash) {
      const col = this.getDef('DestinyCollectibleDefinition', def.collectibleHash);
      if (col) out.collectible = { hash: String(def.collectibleHash), source: col.sourceString, where: this.whereFrom(def.collectibleHash) };
    }
    if (def.seasonHash) out.season = this.entry('DestinySeasonDefinition', def.seasonHash);
    out.section = sectionForItem(def);
    out.variants = this.variants(ITEM_TBL, id);
    out.keywords = this.keywordsFor(id);
    if (def.itemType === 3) out.keywords.push(...this.possibleKeywords(def).filter(k => !out.keywords.some(o => o.id === k.id)));
    if (def.itemCategoryHashes) out.categories = def.itemCategoryHashes.map(h => this.entry('DestinyItemCategoryDefinition', h >>> 0)).filter(Boolean);
    return out;
  }
}
