// Notizie di Bungie per la home, in italiano, dall'elenco pubblico del loro sito. Lì c'è soprattutto Marathon: si tengono quelle su Destiny e su Bungie.
import { publicGet } from './today.js';

const EVERY = 3600e3, RETRY = 5 * 60e3, MANY = 4, PAGES = 4;
const ABOUT = /destiny|twid|\/d2_|bungiecommunity|ofbungie/i, OTHER = /marathon/i;
let cache = [], next = 0, busy = null;

async function read() {
  const out = new Map();
  for (let p = 0; p < PAGES && out.size < MANY; p++) {
    const r = await publicGet(`/Content/Rss/NewsArticles/${p}/?lc=it`);
    for (const a of r.NewsArticles || []) {
      const text = `${a.Title} ${a.Link} ${a.Description}`;
      if (!ABOUT.test(text) || OTHER.test(text) || !/^\/[^/]/.test(a.Link || '') || out.size >= MANY) continue;
      out.set(a.UniqueIdentifier, { title: a.Title.trim(), text: (a.Description || '').trim(), date: a.PubDate, link: `https://www.bungie.net${a.Link}`, image: /^https:\/\//.test(a.ImagePath || '') ? a.ImagePath : '' });
    }
  }
  return [...out.values()];
}

// Se Bungie non risponde restano le ultime lette.
export async function news() {
  if (Date.now() < next) return cache;
  busy ||= read().then(l => { cache = l; next = Date.now() + EVERY; }, e => { next = Date.now() + RETRY; console.error('Notizie non lette:', e.message); }).finally(() => { busy = null; });
  await busy;
  return cache;
}
