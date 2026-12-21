#!/usr/bin/env node
// Scraper templateviral.web.id — tanpa dependency (Node 18+)
//
// Pemakaian:
//   node scraper-templateviral.js                 -> semua kategori, tanpa detail
//   node scraper-templateviral.js --detail        -> + ambil detail tiap template
//   node scraper-templateviral.js --cat capcut    -> hanya CapCut (alight-motion | capcut)
//   node scraper-templateviral.js --limit 20 --detail
//   node scraper-templateviral.js --delay 800 --out hasil.json

const BASE = 'https://templateviral.web.id';
const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf('--' + n); return i < 0 ? d : (args[i + 1]?.startsWith('--') || args[i + 1] === undefined ? true : args[i + 1]); };

const CATS = opt('cat', null) ? [opt('cat')] : ['', 'alight-motion', 'capcut'];
const DETAIL = args.includes('--detail');
const LIMIT = parseInt(opt('limit', '0'), 10) || Infinity;
const DELAY = parseInt(opt('delay', '600'), 10);
const OUT = opt('out', 'templateviral.json');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const UA = 'Mozilla/5.0 (compatible; TemplateViralScraper/1.0)';

async function get(url, tries = 3) {
  for (let i = 1; i <= tries; i++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA, 'Accept-Language': 'id-ID,id;q=0.9' } });
      if (res.status === 429 || res.status >= 500) throw new Error('HTTP ' + res.status);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return await res.text();
    } catch (e) {
      if (i === tries) throw e;
      await sleep(DELAY * i * 2);
    }
  }
}

const decode = (s = '') => s
  .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'").replace(/&nbsp;/g, ' ').trim();

const meta = (html, prop) => {
  const m = html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${prop}["'][^>]*content=["']([^"']*)["']`, 'i'))
    || html.match(new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]*(?:property|name)=["']${prop}["']`, 'i'));
  return m ? decode(m[1]) : '';
};

// Ambil semua link /id/t/{id} beserta judulnya dari halaman listing
function parseListing(html) {
  const out = new Map();
  const re = /<a[^>]+href=["'](?:https?:\\/\\/templateviral\\.web\\.id)?\\/(?:id\\/)?t\\/(\\d+)["'][^>]*>([\\s\\S]*?)<\\/a>/gi;
  let m;
  while ((m = re.exec(html))) {
    const id = m[1];
    const title = decode(m[2].replace(/<[^>]*>/g, ' ').replace(/\\s+/g, ' '));
    if (!out.has(id) || (!out.get(id).title && title)) {
      out.set(id, { id, title, url: `${BASE}/id/t/${id}`, cover: `${BASE}/api/t/${id}/cover` });
    }
  }
  return [...out.values()];
}

// Ambil detail dari halaman /id/t/{id}
function parseDetail(html, item) {
  const h1 = html.match(/<h1[^>]*>([\\s\\S]*?)<\\/h1>/i);
  const desc = meta(html, 'description');
  const type = /alight motion/i.test(meta(html, 'og:title')) ? 'alight-motion'
    : /capcut/i.test(meta(html, 'og:title')) ? 'capcut' : null;
  const photos = desc.match(/(\\d+)\\s*foto/i);
  const dur = desc.match(/(\\d+)\\s*detik/i);
  const ratio = desc.match(/\\b(\\d{1,2}:\\d{1,2})\\b/);
  const similar = [];
  const re = /\\/id\\/t\\/(\\d+)/g;
  let m;
  while ((m = re.exec(html))) if (m[1] !== item.id && !similar.includes(m[1])) similar.push(m[1]);
  return {
    ...item,
    title: h1 ? decode(h1[1].replace(/<[^>]*>/g, '')) : item.title,
    type,
    description: desc,
    photos: photos ? +photos[1] : null,
    duration_sec: dur ? +dur[1] : null,
    ratio: ratio ? ratio[1] : null,
    cover: meta(html, 'og:image') || item.cover,
    similar_ids: similar,
  };
}

(async () => {
  const items = new Map();

  for (const cat of CATS) {
    const url = `${BASE}/id${cat ? '/' + cat : ''}`;
    console.log('Listing:', url);
    try {
      const html = await get(url);
      for (const it of parseListing(html)) {
        if (!items.has(it.id)) items.set(it.id, { ...it, category: cat || 'semua' });
        else if (cat) items.get(it.id).category = cat;
      }
    } catch (e) { console.error('  gagal:', e.message); }
    await sleep(DELAY);
  }

  let list = [...items.values()].slice(0, LIMIT);
  console.log(`Ditemukan ${list.length} template`);

  if (DETAIL) {
    for (let i = 0; i < list.length; i++) {
      try {
        const html = await get(list[i].url);
        list[i] = parseDetail(html, list[i]);
        console.log(`[${i + 1}/${list.length}] ${list[i].title}`);
      } catch (e) { console.error(`[${i + 1}/${list.length}] gagal ${list[i].url}: ${e.message}`); }
      await sleep(DELAY);
    }
  }

  require('fs').writeFileSync(OUT, JSON.stringify(list, null, 2));
  console.log('Tersimpan ->', OUT);
})();
