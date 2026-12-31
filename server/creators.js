// Le build dei creator: quelle appena uscite (dall'elenco pubblico dei video che YouTube dà per ogni canale) e quelle studiate a mano
// (public/expert-builds.js), a rotazione settimanale. Dai video si tiene solo titolo, data e link DIM; il video si guarda nel riquadro di YouTube.
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';
import { dimBuild } from './dim.js';
import { EXPERTS } from '../public/expert-builds.js';

const CHANNELS = [['Mactics', 'UCDs3qLVMtETFv6t-_-JEzrQ'], ['Llama', 'UCFcyPLVTb_5r3JYMdzHoZaw'], ['Esoterickk', 'UCyrWBaDK-oO30Q0DHBp4hYw'], ['Plunderthabooty', 'UCIyCSH_pqV_wOzVYm8s9Hkw']];
const FILE = path.join(config.dataDir, 'creators.json'), EVERY = 2 * 3600e3, RETRY = 10 * 60e3, FRESH = 14 * 86400e3, KEEP = 120, WEEK = 7 * 86400e3;
let saved = null, running = null, nextTry = 0; // saved: { at, builds: [{ by, video, title, at, dim, cls, name, exo }] }
const read = () => saved ||= (() => { try { return JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch { return { at: 0, builds: [] }; } })();
const plain = (s) => s.replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, '\'').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

/** I video di un canale con un link DIM nella descrizione. */
export function readFeed(xml, by) {
  return xml.split('<entry>').slice(1).flatMap(e => { const pick = (re) => e.match(re)?.[1] || '', video = pick(/<yt:videoId>([\w-]{11})</), text = pick(/<media:description>([\s\S]*?)<\/media:description>/);
    const codes = [...new Set([...text.matchAll(/dim\.gg\/([a-z0-9]{5,12})\b/gi)].map(m => m[1].toLowerCase()))].slice(0, 3);
    return video ? codes.map(dim => ({ by, video, dim, title: plain(pick(/<title>([\s\S]*?)<\/title>/)).slice(0, 140), at: pick(/<published>([^<]+)</) })) : []; });
}

async function refresh(store) {
  const have = read(), known = new Set(have.builds.map(b => `${b.video}/${b.dim}`));
  const got = await Promise.all(CHANNELS.map(([by, id]) => fetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${id}`, { signal: AbortSignal.timeout(8e3) }).then(r => r.ok ? r.text() : null).then(x => x && readFeed(x, by)).catch(() => null)));
  if (got.every(x => !x)) { nextTry = Date.now() + RETRY; return; } // YouTube non risponde: restano quelle di prima
  const add = (await Promise.all(got.flatMap(x => x || []).filter(b => !known.has(`${b.video}/${b.dim}`)).slice(0, 40).map(async b => { try { const d = await dimBuild(store, b.dim); return d.subclass ? { ...b, cls: d.cls, name: d.name, exo: d.armor.find(a => a.exotic)?.name || '' } : null; } catch { return null; } }))).filter(Boolean);
  saved = { at: Date.now(), builds: [...add, ...have.builds].sort((a, b) => b.at.localeCompare(a.at)).slice(0, KEEP) };
  try { fs.writeFileSync(FILE, JSON.stringify(saved)); } catch { /* resta in memoria */ }
}

const mix = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h ^= h >>> 15; return Math.imul(h, 2246822507) >>> 0; };
/** { fresh: uscite negli ultimi 14 giorni, week: tutte le altre nell'ordine di questa settimana (classi alternate), until: quando cambia } */
export async function creatorBuilds(store, now = Date.now()) {
  if (now - read().at > EVERY && now > nextTry) { running ||= refresh(store).catch(() => { nextTry = Date.now() + RETRY; }).finally(() => { running = null; }); if (!saved.at) await running; } // la prima volta si aspetta, poi si aggiorna alle spalle
  const all = read().builds, fresh = all.filter(b => now - Date.parse(b.at) < FRESH);
  // La settimana gira con quella del gioco: martedì alle 17 UTC.
  const start = Date.UTC(2024, 0, 2, 17), week = Math.floor((now - start) / WEEK), taken = new Set(fresh.map(b => b.dim));
  const archive = [...new Map([...all, ...EXPERTS.map(e => ({ by: e.by, video: e.video, title: e.title, dim: e.dim, at: '', cls: store.getDef('DestinyInventoryItemDefinition', Number(e.sub))?.classType, name: '', exo: store.entry('DestinyInventoryItemDefinition', Number(e.exo))?.name || '' }))].map(b => [b.dim, b])).values()].filter(b => !taken.has(b.dim));
  const by = [0, 1, 2].map(c => archive.filter(b => b.cls === c).sort((a, b) => mix(week + a.dim) - mix(week + b.dim))), out = [];
  for (let i = 0; by.some(l => l[i]); i++) for (const l of by) if (l[i]) out.push(l[i]);
  return { fresh, week: out, until: new Date(start + (week + 1) * WEEK).toISOString() };
}
