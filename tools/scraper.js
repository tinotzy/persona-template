#!/usr/bin/env node
'use strict';

/**
 * scraper.js v5 — Templary by MkdirCup (schemaVersion 5.0.0)
 * Sumber : https://templateviral.web.id/id
 *
 * Tugas  : HANYA mengambil data & metadata publik template (CapCut / Alight Motion)
 *          dalam format JSON yang siap dipakai editor video. Tidak ada rendering,
 *          FFmpeg, server, atau pengunduhan media — hanya URL yang dicatat.
 *
 * Dependensi : axios, cheerio
 *   npm install --no-save --no-package-lock axios cheerio
 *
 * Jalankan   : node scraper.js > hasil.json
 *
 * stdout -> hanya JSON hasil akhir (console.log)
 * stderr -> log progres & peringatan
 *
 * Opsi CLI (opsional):
 *   --no-details        hanya data dari halaman daftar
 *   --no-related        jangan ikuti "template serupa" di halaman detail
 *   --limit=N           batasi jumlah halaman detail
 *   --delay=MS          jeda antar request (default 1200)
 *   --platform=NAMA     capcut | alight-motion
 *   --compact           JSON satu baris (hemat memori/ukuran di Termux)
 *   --no-sitemap        jangan cari template lewat sitemap.xml
 *   --check-assets      cek URL aset: HEAD, lalu GET 1 byte bila HEAD gagal
 *
 * editableStatus: editable | partially_editable | not_editable.
 * Scraper ini tidak merender atau mengekspor MP4.
 *
 * "preview" berupa URL string/null (objek lama -> "previewInfo").
 * "editable" = true hanya jika durasi, rasio, timeline bertiming yang valid, DAN
 * slot media pengganti yang valid ditemukan. "partially_editable" butuh salah
 * satu dari timeline valid / slot valid; efek, transisi, animasi, atau teks saja
 * tidak cukup.
 *
 * Data dibedakan: editor.clips (klip bawaan), editor.placeholders (penanda di
 * data situs), editor.slots = replaceableSlots (hanya yang lolos validasi).
 *
 * Prinsip data:
 *   - Nilai yang tidak ditemukan = null / [] (tidak ditebak, tidak dummy).
 *   - transitions / effects / animations / struktur hanya diisi jika benar-benar ada
 *     di HTML atau data JSON tertanam pada halaman template itu sendiri.
 *   - Perkiraan dari jumlah foto yang tertulis hanya masuk editor.photoSlotHints
 *     (replaceable: false), bukan editor.slots.
 *   - Ctrl+C mengeluarkan hasil parsial yang sudah terkumpul.
 */

const nodeHttp = require('http');
const nodeHttps = require('https');
let axios;
let cheerio;
try {
  axios = require('axios');
  cheerio = require('cheerio');
} catch (e) {
  // Saat dijalankan sebagai CLI: beri petunjuk lalu keluar. Saat di-require (uji):
  // lempar error supaya proses pemanggil tidak ikut mati.
  if (require.main !== module) throw e;
  console.error(`[scraper] Dependensi gagal dimuat: ${e.message.split('\n')[0]}`);
  console.error('[scraper] Jalankan: npm install --no-save --no-package-lock axios cheerio (Node.js 20+)');
  process.exit(1);
}

/* ----------------------------- KONFIGURASI ----------------------------- */

const BRAND = 'Templary by MkdirCup';
const SCHEMA_VERSION = '5.0.0';

const CONFIG = {
  baseUrl: 'https://templateviral.web.id',
  localePrefix: '/id',
  startUrls: [
    'https://templateviral.web.id/id',
    'https://templateviral.web.id/id/capcut',
    'https://templateviral.web.id/id/alight-motion',
  ],
  platform: null, // 'capcut' | 'alight-motion' | null (keduanya)
  timeoutMs: 15000,
  delayMs: 1200,
  jitterMs: 400,
  maxRetries: 2,
  maxListPages: 100, // batas pengaman halaman daftar/filter/pagination
  maxContentBytes: 5 * 1024 * 1024,
  fetchDetails: true,
  followRelated: true,
  detailLimit: Infinity,
  respectRobots: true,
  useSitemap: true,
  maxSitemaps: 50,
  maxConsecutiveFailures: 5,
  checkAssets: false,
  maxAssetChecks: 300,
  minDelayMs: 500,
  maxRetryAfterMs: 120000,
  pretty: true,
  userAgent: 'Mozilla/5.0 (compatible; TemplaryScraper/5.0; +Templary by MkdirCup)',
};

for (const arg of process.argv.slice(2)) {
  if (arg === '--no-details') CONFIG.fetchDetails = false;
  else if (arg === '--no-related') CONFIG.followRelated = false;
  else if (arg === '--check-assets') CONFIG.checkAssets = true;
  else if (arg === '--no-sitemap') CONFIG.useSitemap = false;
  else if (arg === '--compact') CONFIG.pretty = false;
  else if (/^--(limit|delay)=\d+$/.test(arg)) {
    const [k, v] = arg.slice(2).split('=');
    CONFIG[k === 'limit' ? 'detailLimit' : 'delayMs'] = Number(v);
  } else if (/^--platform=(capcut|alight-?motion|alight)$/i.test(arg)) {
    CONFIG.platform = /capcut/i.test(arg) ? 'capcut' : 'alight-motion';
  } else if (require.main === module) {
    console.error(`[scraper] Opsi tidak dikenal/tidak valid: ${arg}`);
    process.exit(2);
  }
}
CONFIG.delayMs = Math.max(CONFIG.minDelayMs, CONFIG.delayMs);
if (CONFIG.platform) CONFIG.startUrls = [`${CONFIG.baseUrl}${CONFIG.localePrefix}/${CONFIG.platform}`];

const HOST = new URL(CONFIG.baseUrl).host;

// Keep-alive + socket terbatas: hemat koneksi & ramah untuk Termux
const client = axios.create({
  timeout: CONFIG.timeoutMs,
  responseType: 'text',
  maxRedirects: 5,
  maxContentLength: CONFIG.maxContentBytes,
  httpAgent: new nodeHttp.Agent({ keepAlive: true, maxSockets: 2 }),
  httpsAgent: new nodeHttps.Agent({ keepAlive: true, maxSockets: 2 }),
  headers: {
    'User-Agent': CONFIG.userAgent,
    Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
    'Accept-Language': 'id-ID,id;q=0.9,en;q=0.5',
  },
  validateStatus: () => true, // status ditangani manual
  beforeRedirect: (opts) => {
    // Redirect tidak boleh keluar situs atau masuk ke jalur terlarang.
    if (!isInternal(opts.href) || !robotsAllows(opts.href)) throw new Error(`redirect ditolak: ${opts.href}`);
  },
});

/* ------------------------------- UTILITAS ------------------------------ */

const log = (...a) => console.error('[scraper]', ...a);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const politeDelay = () => sleep(CONFIG.delayMs + Math.floor(Math.random() * CONFIG.jitterMs));
const clean = (s) => (s == null ? null : String(s).replace(/\s+/g, ' ').trim() || null);
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

function absUrl(href, base) {
  if (!href) return null;
  try {
    const u = new URL(href, base);
    if (!/^https?:$/.test(u.protocol)) return null;
    u.hash = '';
    if (u.hostname === 'templateviral.web.id') u.protocol = 'https:';
    return u.toString();
  } catch {
    return null;
  }
}

function normalizeInternal(url) {
  const u = new URL(url);
  if (u.pathname.length > 1) u.pathname = u.pathname.replace(/\/+$/, '');
  // Satu template = satu URL, apa pun bahasa di tautannya.
  u.pathname = u.pathname.replace(/^\/(?!id\/)[a-z]{2}\/t\/(\d+)$/i, '/id/t/$1');
  return u.toString();
}

const isInternal = (url) => {
  try { return new URL(url).host === HOST; } catch { return false; }
};

/* ------------------------------- ROBOTS.TXT ----------------------------- */

const robotsRules = [];
const robotsSitemaps = [];

function parseRobots(text) {
  const groups = [];
  let group = null;
  let lastWasAgent = false;
  for (const raw of String(text).split(/\r?\n/)) {
    const m = raw.split('#')[0].trim().match(/^([A-Za-z-]+)\s*:\s*(.*)$/);
    if (!m) continue;
    const key = m[1].toLowerCase();
    const val = m[2].trim();
    if (key === 'sitemap') { robotsSitemaps.push(val); continue; }
    if (key === 'user-agent') {
      if (!lastWasAgent) { group = { agents: [], lines: [] }; groups.push(group); }
      group.agents.push(val.toLowerCase());
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (group) group.lines.push([key, val]);
  }
  // Grup khusus scraper ini diutamakan, jika tidak ada pakai "*".
  let chosen = groups.filter((g) => g.agents.some((a) => a !== '*' && a && 'templaryscraper'.startsWith(a)));
  if (!chosen.length) chosen = groups.filter((g) => g.agents.includes('*'));
  for (const [key, val] of chosen.flatMap((g) => g.lines)) {
    if ((key === 'disallow' || key === 'allow') && val) {
      const anchored = val.endsWith('$');
      const body = (anchored ? val.slice(0, -1) : val).replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
      robotsRules.push({ allow: key === 'allow', len: val.length, re: new RegExp('^' + body + (anchored ? '$' : '')) });
    } else if (key === 'crawl-delay') {
      const sec = parseFloat(val);
      if (sec > 0) CONFIG.delayMs = Math.max(CONFIG.delayMs, sec * 1000);
    }
  }
}

/** false = robots.txt tidak dapat dipastikan (5xx/429/jaringan), crawl dibatalkan. */
async function loadRobots() {
  if (!CONFIG.respectRobots) return true;
  const url = `${CONFIG.baseUrl}/robots.txt`;
  let reason = null;
  for (let attempt = 0; attempt <= CONFIG.maxRetries; attempt++) {
    try {
      const res = await client.get(url);
      if (res.status === 200) {
        parseRobots(res.data);
        log(`robots.txt dimuat (${robotsRules.length} aturan, jeda ${CONFIG.delayMs}ms)`);
        return true;
      }
      if (res.status >= 400 && res.status < 500 && res.status !== 429) return true; // tidak ada robots.txt
      reason = `HTTP ${res.status}`;
    } catch (e) {
      reason = e.message;
    }
    if (attempt < CONFIG.maxRetries) await sleep(2000 * (attempt + 1));
  }
  noteError(url, `robots.txt gagal dimuat (${reason}); crawl dibatalkan`);
  return false;
}

function robotsAllows(url) {
  if (!robotsRules.length) return true;
  const u = new URL(url);
  const target = u.pathname + u.search;
  let best = null;
  for (const r of robotsRules) {
    if (r.re.test(target) && (!best || r.len > best.len || (r.len === best.len && r.allow))) best = r;
  }
  return !best || best.allow;
}

/* -------------------------------- REQUEST ------------------------------- */

const errors = [];
const noteError = (url, reason) => {
  errors.push({ url, reason });
  log(`GAGAL ${url} -> ${reason}`);
};

let rateLimited = false; // true = seluruh request dihentikan
let failStreak = 0;
let truncated = false; // true = ada batas pengaman yang memotong hasil

function giveUp(url, reason) {
  noteError(url, reason);
  if (++failStreak >= CONFIG.maxConsecutiveFailures && !rateLimited) {
    rateLimited = true;
    noteError(url, `${failStreak} kegagalan server/jaringan beruntun; crawl dihentikan`);
  }
  return null;
}

/** Ambil HTML/XML. Mengembalikan string, atau null jika gagal / tidak diizinkan. */
async function fetchHtml(url, checkFinal) {
  if (rateLimited) return null;
  if (!robotsAllows(url)) {
    noteError(url, 'dilarang oleh robots.txt (dilewati)');
    return null;
  }
  for (let attempt = 0; attempt <= CONFIG.maxRetries; attempt++) {
    try {
      // AbortSignal = batas waktu total (timeout axios tidak menutup respons yang menetes).
      const res = await client.get(url, { signal: AbortSignal.timeout(CONFIG.timeoutMs * 2) });
      const status = res.status;

      if (status === 200) {
        failStreak = 0;
        const type = String(res.headers['content-type'] || '');
        if (!/html|xml/i.test(type) && !/\.xml$/i.test(new URL(url).pathname)) {
          noteError(url, `content-type bukan HTML (${type || 'kosong'})`);
          return null;
        }
        const finalUrl = res.request && res.request.res && res.request.res.responseUrl;
        if (checkFinal && finalUrl && !checkFinal(finalUrl)) {
          noteError(url, `dialihkan ke halaman lain (${finalUrl}); tidak diparsing`);
          return null;
        }
        return String(res.data);
      }
      if (status === 429 || status >= 500) {
        const header = res.headers['retry-after'];
        let wait = /^\d+$/.test(header || '') ? Number(header) * 1000 : Date.parse(header || '') - Date.now();
        if (!(wait > 0)) wait = 2000 * (attempt + 1);
        if (wait > CONFIG.maxRetryAfterMs) {
          rateLimited = true;
          noteError(url, `HTTP ${status}, Retry-After terlalu lama; crawl dihentikan`);
          return null;
        }
        if (attempt < CONFIG.maxRetries) {
          log(`HTTP ${status} pada ${url}, coba lagi dalam ${wait}ms`);
          await sleep(wait);
          continue;
        }
        if (status === 429) rateLimited = true;
        return giveUp(url, `HTTP ${status} setelah ${attempt + 1} percobaan`);
      }
      failStreak = 0;
      // 401/403 = proteksi situs, tidak dilewati.
      noteError(url, `HTTP ${status}`);
      return null;
    } catch (e) {
      // Kegagalan yang pasti berulang tidak dicoba lagi.
      if (/redirect ditolak|maxContentLength/i.test(e.message)) {
        noteError(url, e.message);
        return null;
      }
      if (attempt < CONFIG.maxRetries) {
        const wait = 2000 * (attempt + 1);
        log(`Error jaringan (${e.code || e.message}) pada ${url}, coba lagi dalam ${wait}ms`);
        await sleep(wait);
        continue;
      }
      return giveUp(url, `${e.code || 'ERR'}: ${e.message}`);
    }
  }
  return null;
}

/* --------------------------- PARSER: HALAMAN DAFTAR --------------------- */

// Pola URL aktual: https://templateviral.web.id/id/t/{id}
const DETAIL_RE = /^\/(?:[a-z]{2}\/)?t\/(\d+)$/i;
// Daftar kategori/filter: /id/capcut, /id/alight-motion, /id/capcut/3-foto, /id/alight-motion/9-16
const LISTING_RE = /^\/id\/(capcut|alight-motion)(?:\/([^/]+))?$/i;

const platformName = (slug) => (/capcut/i.test(slug) ? 'CapCut' : /alight/i.test(slug) ? 'Alight Motion' : null);

/** /_next/image?url=ASLI -> URL asli. */
function unwrapImage(url) {
  if (!url) return null;
  const u = new URL(url);
  return u.pathname === '/_next/image' && u.searchParams.get('url') ? absUrl(u.searchParams.get('url'), url) : url;
}

function pickImg($img, base) {
  if (!$img || !$img.length) return null;
  let src = $img.attr('src') || $img.attr('data-src') || null;
  if (!src || src.startsWith('data:')) {
    const srcset = $img.attr('srcset') || $img.attr('data-srcset');
    if (srcset) src = srcset.trim().split(/\s+/)[0].replace(/,$/, ''); // URL boleh mengandung koma
  }
  return src && !src.startsWith('data:') ? unwrapImage(absUrl(src, base)) : null;
}

/** Ambil semua kartu template (link ke /t/{id}). `scope` = selection cheerio (opsional). */
function parseTemplateLinks($, pageUrl, scope) {
  const $scope = scope || $.root();
  const out = [];
  $scope.find('a[href]').each((_, el) => {
    const $a = $(el);
    const url = absUrl($a.attr('href'), pageUrl);
    if (!url || !isInternal(url)) return;
    const m = new URL(url).pathname.replace(/\/+$/, '').match(DETAIL_RE);
    if (!m) return;

    const $img = $a.find('img').first();
    out.push({
      id: m[1],
      url: normalizeInternal(url),
      name:
        clean($a.find('h2, h3, h4').first().text()) ||
        clean($a.attr('title')) ||
        clean($a.attr('aria-label')) ||
        clean($a.text()) ||
        clean($img.attr('alt')),
      listThumbnail: pickImg($img, pageUrl),
    });
  });
  return out;
}

const platformAllowed = (path) => {
  if (!CONFIG.platform) return true;
  const m = path.match(LISTING_RE);
  return !!m && m[1].toLowerCase() === CONFIG.platform;
};

/** Temukan halaman daftar lain (kategori, filter, pagination) di halaman ini. */
function parseListingLinks($, pageUrl) {
  const found = new Set();
  const consider = (href) => {
    const url = absUrl(href, pageUrl);
    if (!url || !isInternal(url)) return;
    const u = new URL(url);
    const path = u.pathname.replace(/\/+$/, '') || '/';
    const basePath = path.replace(/\/page\/\d+$/i, '') || '/';
    if (!basePath.startsWith(CONFIG.localePrefix)) return;

    const isRoot = basePath === CONFIG.localePrefix;
    const isCategory = LISTING_RE.test(basePath);
    if (!(isRoot || isCategory)) return; // pagination hanya valid di halaman daftar
    if (CONFIG.platform && !platformAllowed(basePath)) return;

    // Hanya parameter "page" yang dipertahankan
    let page = u.searchParams.get('page');
    if (page === '1') page = null;
    u.pathname = u.pathname.replace(/\/page\/1\/?$/i, '') || '/';
    u.search = page ? `?page=${encodeURIComponent(page)}` : '';
    found.add(normalizeInternal(u.toString()));
  };

  $('a[href]').each((_, el) => consider($(el).attr('href')));
  $('link[rel="next"], a[rel="next"]').each((_, el) => consider($(el).attr('href')));
  return [...found];
}

function listingContext(pageUrl) {
  const path = new URL(pageUrl).pathname.replace(/\/page\/\d+$/i, '').replace(/\/+$/, '');
  const m = path.match(LISTING_RE);
  return { platformHint: m ? platformName(m[1]) : null, filter: m && m[2] ? m[2] : null };
}

/* --------------------- DATA TERTANAM (JSON di dalam HTML) ---------------- */

const MAX_SCRIPT_BYTES = 5 * 1024 * 1024;
const MAX_WALK_NODES = 60000;
const MAX_DEPTH = 12;
const MAX_ITEMS = 500;
const MAX_ITEM_BYTES = 20000;
const MAX_STRUCTURE_BYTES = 300000;
// Bagian data yang bukan milik template ini (daftar serupa, navigasi, terjemahan UI, dsb.)
const EXCLUDE_KEYS = /^(related|similar|recommend|suggest|catalog|templates|nav|menu|footer|header|faq|messages|translations|i18n|locale|seo)/i;

const VIDEO_EXT = /\.(mp4|webm|mov|m4v|m3u8|mpd)(\?|#|$)/i;
const AUDIO_EXT = /\.(mp3|m4a|aac|wav|ogg)(\?|#|$)/i;
const FONT_EXT = /\.(ttf|otf|woff2?)(\?|#|$)/i;
const IMAGE_EXT = /\.(jpe?g|png|webp|gif|avif)(\?|#|$)/i;

function tryJson(text) {
  try { return JSON.parse(text); } catch { return null; }
}

/** Objek/array JSON pertama di awal teks; kode setelahnya diabaikan. */
function firstJson(text) {
  const s = text.trim();
  if (s[0] !== '{' && s[0] !== '[') return null;
  let depth = 0;
  let inString = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (inString) {
      if (c === '\\') i++;
      else if (c === '"') inString = false;
    } else if (c === '"') inString = true;
    else if (c === '{' || c === '[') depth++;
    else if ((c === '}' || c === ']') && --depth === 0) return tryJson(s.slice(0, i + 1));
  }
  return null;
}

/** Kumpulkan semua JSON yang tertanam: JSON-LD, __NEXT_DATA__, script JSON, dan chunk Next.js flight. */
function collectEmbeddedData($) {
  const roots = [];
  let flight = '';

  $('script').each((_, el) => {
    const $s = $(el);
    const type = String($s.attr('type') || '').toLowerCase();
    const id = $s.attr('id') || '';
    const text = $s.html();
    if (!text || text.length > MAX_SCRIPT_BYTES) return;

    if (type === 'application/ld+json') {
      const data = tryJson(text);
      if (data) roots.push({ source: 'json-ld', data });
    } else if (id === '__NEXT_DATA__' || type === 'application/json') {
      const data = tryJson(text);
      if (data) roots.push({ source: id === '__NEXT_DATA__' ? 'next-data' : 'json-script', data });
    } else if (/^\s*window\.__TV_INITIAL__\s*=/.test(text)) {
      // Data halaman detail TemplateViral (JSON di dalam script biasa)
      const data = firstJson(text.slice(text.indexOf('=') + 1));
      if (data) roots.push({ source: 'tv-initial', data });
      else log('window.__TV_INITIAL__ tidak bisa diparsing; dilewati');
    } else if (text.includes('__next_f.push')) {
      const re = /self\.__next_f\.push\(\[\d+,\s*"([^"\\]*(?:\\.[^"\\]*)*)"\]\)/g;
      let m;
      while ((m = re.exec(text))) {
        const piece = tryJson('"' + m[1] + '"');
        if (typeof piece === 'string') flight += piece;
        if (flight.length > MAX_SCRIPT_BYTES * 2) break;
      }
    }
  });

  if (flight) {
    let n = 0;
    for (const line of flight.split('\n')) {
      if (n++ > 5000) break;
      const m = line.match(/^[0-9a-f]+:([[{].*)$/i);
      if (!m) continue;
      const data = tryJson(m[1]);
      if (data) roots.push({ source: 'next-flight', data });
    }
  }
  return roots;
}

/** Hanya string yang benar-benar berbentuk URL/nama file (teks biasa bukan URL). */
const looksLikeUrl = (s) => typeof s === 'string' && !/\s/.test(s.trim()) &&
  (/^(https?:)?\/\/|^\.{0,2}\//i.test(s.trim()) || [VIDEO_EXT, AUDIO_EXT, IMAGE_EXT, FONT_EXT].some((re) => re.test(s.trim())));

const idOf = (o) => (o.id != null ? o.id : o.templateId != null ? o.templateId : o.template_id);
const TEMPLATE_HINTS = /^(title|name|thumbnail|cover|duration|durationMs|aspect_?ratio|ratio|preview|previewUrl|video_?url|category|platform|photo_?count|slug|timeline|layers)$/i;

/** Cari objek template dengan id tertentu (kandidat paling mirip template, bukan sekadar id sama). */
function findNodeById(root, id) {
  const stack = [root];
  let n = 0;
  let best = null;
  let bestScore = 0;
  while (stack.length && n++ < MAX_WALK_NODES) {
    const cur = stack.pop();
    if (!cur || typeof cur !== 'object') continue;
    if (!Array.isArray(cur)) {
      const idv = idOf(cur);
      if (idv != null && String(idv) === id && Object.keys(cur).length >= 3) {
        const score = Object.keys(cur).filter((k) => TEMPLATE_HINTS.test(k)).length;
        if (score > bestScore) { best = cur; bestScore = score; }
      }
    }
    for (const v of Array.isArray(cur) ? cur : Object.values(cur)) {
      if (v && typeof v === 'object') stack.push(v);
    }
  }
  return best;
}

/** Tanpa kecocokan id, hanya ambil data yang jelas milik halaman ini (hindari data template lain). */
function fallbackScopes(roots, id) {
  const out = [];
  const own = (o) => isObj(o) && (idOf(o) == null || String(idOf(o)) === id || /^(https?:|#)/.test(String(o['@id'] || '')));
  for (const r of roots) {
    if (r.source === 'json-ld') {
      const list = [].concat(r.data && r.data['@graph'] ? r.data['@graph'] : r.data);
      for (const o of list) {
        if (own(o) && /VideoObject|CreativeWork|MediaObject/.test(String(o['@type']))) out.push({ source: r.source, data: o });
      }
    } else {
      const stack = [r.data];
      let n = 0;
      while (stack.length && n++ < MAX_WALK_NODES) {
        const cur = stack.pop();
        if (!cur || typeof cur !== 'object') continue;
        for (const [k, v] of Object.entries(cur)) {
          if (/^template(_?data|_?detail)?$/i.test(k) && own(v)) out.push({ source: r.source, data: v });
          else if (v && typeof v === 'object' && !EXCLUDE_KEYS.test(k)) stack.push(v);
        }
      }
    }
  }
  return out;
}

const FIELD = {
  transitions: /^(transitions?|transisi)$/i,
  effects: /^(effects?|efek)$/i,
  animations: /^(animations?|animasi|key_?frames?)$/i,
  filters: /^(filters?)$/i,
  fonts: /^(fonts?|font_?url|font_?file)$/i,
  audio: /^(audio|audios|audio_?tracks?|music|sounds?|songs?|bgm)$/i,
  textElements: /^(texts|text_?elements?|text_?layers?|text_?placeholders?|captions|subtitles)$/i,
  layers: /^(layers?)$/i,
  timeline: /^(timeline|tracks?|sequence|segments|scenes)$/i,
  slots: /^slots?$/i,
  placeholders: /^placeholders?$/i,
  clips: /^clips?$/i,
  media: /^(media|medias|assets?|photos?|images?|videos?|previews?|segments|scenes)$/i,
  structure: /^(timeline|structure|struktur|tracks?|composition|sequence)$/i,
};

const pickScalar = (o, keys) => {
  for (const k of keys) if (o[k] != null && typeof o[k] !== 'object') return o[k];
  return null;
};

function capRaw(v) {
  try {
    const s = JSON.stringify(v);
    return s && s.length <= MAX_ITEM_BYTES ? v : null;
  } catch { return null; }
}

/* ------------------------------ VALIDASI -------------------------------- */

/** Angka terhingga dari number / string angka. Selain itu null. */
function toNum(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  return typeof v === 'string' && /^-?\d+(\.\d+)?$/.test(v.trim()) ? Number(v) : null;
}
const inRange = (v, min, max) => { const n = toNum(v); return n != null && n > min && n <= max ? n : null; };
const validDuration = (v) => inRange(v, 0, 3600);
const validFrameRate = (v) => inRange(v, 0, 240);
const validCount = (v) => { const n = inRange(v, 0, 200); return Number.isInteger(n) ? n : null; };
const validRatio = (v) => {
  const m = typeof v === 'string' && v.trim().match(/^([1-9]\d?)\s*:\s*([1-9]\d?)$/);
  return m ? `${m[1]}:${m[2]}` : null;
};
const validUrl = (v, base) => (typeof v === 'string' && v.trim() && !/\s/.test(v.trim()) ? absUrl(v.trim(), base) : null);
const validText = (v) => (typeof v === 'string' ? clean(v) : null);
const validResolution = (r) => {
  const w = isObj(r) ? inRange(r.width, 0, 16384) : null;
  const h = isObj(r) ? inRange(r.height, 0, 16384) : null;
  return w && h ? { width: w, height: h } : null;
};

/**
 * Timing dalam DETIK. Kunci berakhiran Ms dibagi 1000; kunci lain dianggap detik
 * dan akan ditolak bila melewati durasi total (satuan tidak ditebak).
 * null = elemen tidak menyatakan posisi waktu.
 */
function readTiming(v) {
  const scale = /^(ms|milliseconds?)$/i.test(String(v.timeUnit || '')) ? 1000 : 1;
  const read = (msKeys, keys) => {
    for (const k of msKeys) if (v[k] != null) { const n = toNum(v[k]); return n == null ? NaN : n / 1000; }
    for (const k of keys) if (v[k] != null && typeof v[k] !== 'object') { const n = toNum(v[k]); return n == null ? NaN : n / scale; }
    return null;
  };
  const start = read(['startMs', 'start_ms'], ['startTime', 'start_time', 'start', 'from']);
  let end = read(['endMs', 'end_ms'], ['endTime', 'end_time', 'end', 'to']);
  const duration = read(['durationMs', 'duration_ms'], ['durationSeconds', 'duration']);
  const isContainer = ['clips', 'layers', 'items', 'segments', 'tracks'].some((k) => Array.isArray(v[k]));
  // Tidak menyatakan posisi waktu sama sekali; durasi pada wadah track bukan timing elemen.
  if (start == null && end == null && (duration == null || isContainer)) return null;
  if (end == null && start != null && duration != null) end = start + duration;
  // Number.isFinite menolak null/NaN, sehingga null tidak pernah dibandingkan sebagai 0.
  const valid = Number.isFinite(start) && Number.isFinite(end) && start >= 0 && end > start &&
    (duration == null || (duration > 0 && Math.abs(end - start - duration) <= 0.5));
  return valid ? { start, end, valid: true } : { start: null, end: null, valid: false };
}

/** Bersihkan item sebelum masuk JSON: tipe salah -> null, bukan diteruskan. */
function sanitizeItems(list, base) {
  if (!Array.isArray(list)) return [];
  return list.filter(isObj).map((i) => {
    const out = { ...i };
    for (const k of ['x', 'y', 'width', 'height', 'scale', 'rotation', 'opacity', 'zIndex', 'fontSize', 'volume']) {
      if (out[k] != null && typeof out[k] !== 'string' && !Number.isFinite(out[k])) out[k] = null;
    }
    // Semua waktu di output dalam detik; kunci *Ms dibagi 1000, nilai tidak sah -> null.
    const raw = isObj(i.raw) ? i.raw : {};
    const ms = /^(ms|milliseconds?)$/i.test(String(raw.timeUnit || ''));
    for (const [k, msKeys] of [['startTime', ['startMs', 'start_ms']], ['endTime', ['endMs', 'end_ms']], ['duration', ['durationMs', 'duration_ms']]]) {
      const msKey = msKeys.find((x) => raw[x] != null);
      let n = toNum(msKey ? raw[msKey] : out[k]);
      if (n != null && (msKey || ms)) n /= 1000;
      out[k] = n != null && (k === 'duration' ? n > 0 : n >= 0) ? n : null;
    }
    if (out.timing) {
      if (out.timing.valid) {
        out.startTime = out.timing.start;
        out.endTime = out.timing.end;
        out.duration = Math.round((out.timing.end - out.timing.start) * 1000) / 1000;
      } else { out.startTime = null; out.endTime = null; out.duration = null; }
    }
    out.timeUnit = out.startTime != null || out.duration != null ? 's' : null;
    if (out.assetUrl != null) out.assetUrl = validUrl(out.assetUrl, base);
    for (const k of ['name', 'type', 'text']) if (out[k] != null) out[k] = validText(out[k]);
    return out;
  });
}

/** Normalisasi satu item transisi/efek/animasi/slot. Satuan waktu dibiarkan apa adanya (tidak diasumsikan). */
function normalizeItem(v, path, index) {
  if (v == null) return null;
  if (typeof v === 'string') return clean(v) && !/^(none|null|false|-)$/i.test(v.trim()) ? { name: clean(v), source: path } : null;
  if (!isObj(v)) return null;
  const sub = (k) => (isObj(v[k]) ? v[k] : {});
  const sources = [v, sub('transform'), sub('position'), sub('size'), sub('style'), sub('textStyle')];
  const prop = (...keys) => {
    for (const o of sources) {
      const found = pickScalar(o, keys);
      if (found != null) return found;
    }
    return null;
  };
  return {
    id: pickScalar(v, ['id', 'layerId', 'slotId']),
    zIndex: prop('zIndex', 'z_index', 'layerOrder', 'order'),
    x: prop('x', 'positionX', 'left'),
    y: prop('y', 'positionY', 'top'),
    width: prop('width', 'w'),
    height: prop('height', 'h'),
    scale: prop('scale'),
    rotation: prop('rotation', 'rotate'),
    opacity: prop('opacity', 'alpha'),
    font: prop('fontFamily', 'fontName', 'font'),
    fontSize: prop('fontSize', 'font_size'),
    color: prop('color', 'textColor', 'fontColor'),
    align: prop('textAlign', 'alignment', 'align'),
    volume: prop('volume', 'gain'),
    easing: prop('easing'),
    replaceable: prop('replaceable', 'isReplaceable', 'isPlaceholder'),
    assetUrl: pickScalar(v, ['url', 'src', 'assetUrl', 'videoUrl', 'imageUrl', 'audioUrl', 'fontUrl']),
    timeUnit: ['startMs', 'durationMs', 'duration_ms'].some((k) => v[k] != null) ? 'ms' : null,
    index: index != null ? index : pickScalar(v, ['index', 'order', 'position', 'slot']),
    name: clean(pickScalar(v, ['name', 'title', 'label', 'type', 'id'])),
    type: clean(pickScalar(v, ['type', 'kind'])),
    startTime: pickScalar(v, ['startTime', 'start_time', 'start', 'from', 'startMs']),
    endTime: pickScalar(v, ['endTime', 'end_time', 'end', 'to', 'endMs']),
    duration: pickScalar(v, ['duration', 'durationMs', 'duration_ms', 'durationSeconds']),
    source: path,
    text: clean(pickScalar(v, ['text', 'content', 'value', 'defaultText'])),
    placeholder: pickScalar(v, ['placeholder', 'isPlaceholder', 'hint']),
    timing: readTiming(v),
    keyframes: Array.isArray(v.keyframes || v.keyFrames) ? capRaw(v.keyframes || v.keyFrames) : null,
    raw: capRaw(v),
  };
}

function guessMediaType(url, hint) {
  if (VIDEO_EXT.test(url)) return 'video';
  if (AUDIO_EXT.test(url)) return 'audio';
  if (IMAGE_EXT.test(url)) return 'image';
  if (FONT_EXT.test(url)) return 'font';
  if (/font/i.test(hint || '')) return 'font';
  if (/video|preview/i.test(hint || '')) return 'video';
  if (/audio|music|sound/i.test(hint || '')) return 'audio';
  if (/image|photo|poster|cover|thumb/i.test(hint || '')) return 'image';
  return null;
}

/** Ekstrak metadata editor dari data JSON tertanam (hanya yang benar-benar ada). */
function extractStructured(roots, id, pageUrl) {
  const out = {
    transitions: [], effects: [], animations: [], media: [], slots: [], placeholders: [], clips: [],
    textElements: [], layers: [], timeline: [], resolution: null,
    filters: [], fonts: [], audio: [],
    structure: null, previewUrls: [], scalars: {}, scoped: false,
  };
  if (!roots.length) return out;

  let scopes = [];
  for (const r of roots) {
    const hit = findNodeById(r.data, id);
    if (hit) scopes.push({ source: r.source, data: hit });
  }
  out.scoped = scopes.length > 0;
  if (!out.scoped) scopes = fallbackScopes(roots, id);
  out.scoped = scopes.length > 0;

  const mediaSeen = new Set();
  const addMedia = (url, role, type, extra) => {
    if (!looksLikeUrl(url)) return;
    const abs = absUrl(url.trim(), pageUrl);
    if (!abs || mediaSeen.has(abs)) return;
    mediaSeen.add(abs);
    if (out.media.length < MAX_ITEMS) {
      out.media.push({ type: type || guessMediaType(abs, role), role, url: abs, order: null, ...(extra || {}), source: 'json' });
    }
  };
  const pushItems = (list, val, path) => {
    const arr = Array.isArray(val) ? val : [val];
    arr.forEach((v, i) => {
      const it = normalizeItem(v, path, Array.isArray(val) ? i : null);
      if (it && list.length < MAX_ITEMS) list.push(it);
    });
  };
  const addMediaFrom = (val, key, path) => {
    const arr = Array.isArray(val) ? val : [val];
    arr.forEach((v, i) => {
      if (typeof v === 'string') addMedia(v, key, null, { order: Array.isArray(val) ? i : null });
      else if (isObj(v)) {
        const u = pickScalar(v, ['url', 'src', 'href', 'videoUrl', 'imageUrl', 'previewUrl', 'poster', 'thumbnail']);
        if (typeof u === 'string') {
          const t = pickScalar(v, ['type', 'kind', 'mediaType']);
          addMedia(u, key, t && /video|image|audio/i.test(t) ? String(t).toLowerCase() : null, {
            order: pickScalar(v, ['order', 'index', 'position']) != null ? pickScalar(v, ['order', 'index', 'position']) : (Array.isArray(val) ? i : null),
            width: typeof v.width === 'number' ? v.width : undefined,
            height: typeof v.height === 'number' ? v.height : undefined,
          });
        }
      }
    });
  };

  const classify = (key, val, path, depth) => {
    const atRoot = depth <= 1;
    const nested = /(^|\.)(layers?|slots?|clips?|timeline|tracks?|segments|scenes|placeholders?|assets?)(\.|$)/i.test(path);
    // Nama creator & frame rate hanya jika tertulis di data template
    if (/^(creator|author)(_?name)?$/i.test(key) && !out.scalars.creator) {
      const c = clean(isObj(val) ? pickScalar(val, ['name', 'username', 'displayName']) : typeof val === 'string' ? val : null);
      if (c) out.scalars.creator = c;
    }
    if (/^(fps|frame_?rate)$/i.test(key) && Number(val) > 0 && Number(val) <= 240) out.scalars.frameRate = Number(val);
    if (FIELD.fonts.test(key)) {
      for (const f of [].concat(val)) {
        const name = clean(typeof f === 'string' ? f : isObj(f) ? pickScalar(f, ['family', 'name', 'fontFamily']) : null);
        const url = isObj(f) ? pickScalar(f, ['url', 'src']) : null;
        const link = url || (name && FONT_EXT.test(name) ? name : null);
        if (link) addMedia(link, 'font', 'font');
        if (name && !out.fonts.some((x) => x.name === name)) out.fonts.push({ name, url: looksLikeUrl(link) ? absUrl(link, pageUrl) : null, source: path });
      }
    }
    if (val && typeof val === 'object') {
      if (FIELD.filters.test(key)) pushItems(out.filters, val, path);
      if (FIELD.audio.test(key)) {
        pushItems(out.audio, val, path);
        addMediaFrom(val, 'audio', path);
      }
      if (FIELD.layers.test(key)) addMediaFrom(val, key, path);
      if (FIELD.textElements.test(key)) pushItems(out.textElements, val, path);
      if (FIELD.layers.test(key)) {
        pushItems(out.layers, val, path);
        for (const v of [].concat(val)) {
          if (isObj(v) && /^text$/i.test(String(v.type || v.kind))) pushItems(out.textElements, v, path);
        }
      }
      if (FIELD.timeline.test(key) && Array.isArray(val)) pushItems(out.timeline, val, path);
      if (/^resolution$/i.test(key) && val.width > 0 && val.height > 0) out.resolution = { width: val.width, height: val.height };
    }

    if (FIELD.transitions.test(key)) pushItems(out.transitions, val, path);
    else if (FIELD.effects.test(key)) pushItems(out.effects, val, path);
    else if (FIELD.animations.test(key)) pushItems(out.animations, val, path);
    else if (['slots', 'placeholders', 'clips'].some((k) => FIELD[k].test(key)) && Array.isArray(val)) {
      const kind = ['slots', 'placeholders', 'clips'].find((k) => FIELD[k].test(key));
      val.forEach((v, i) => {
        const it = isObj(v) ? normalizeItem(v, `${path}[${i}]`, i) : null;
        if (it && out[kind].length < MAX_ITEMS) out[kind].push(it);
      });
    } else if (FIELD.media.test(key) && val != null && typeof val !== 'number' && typeof val !== 'boolean') {
      addMediaFrom(val, key, path);
    } else if (FIELD.structure.test(key) && val && typeof val === 'object' && !out.structure) {
      const raw = JSON.stringify(val).length <= MAX_STRUCTURE_BYTES ? val : null;
      if (raw) out.structure = { source: path, data: raw };
    }

    if (typeof val === 'string') {
      const s = val.trim();
      if (depth <= 2 && !nested && /^(preview_?url|video_?url|preview_?video|video_?src|content_?url)$/i.test(key) && looksLikeUrl(s)) out.previewUrls.push(s);
      else if (out.scoped && /^(https?:)?\/\//.test(s) && (VIDEO_EXT.test(s) || AUDIO_EXT.test(s) || IMAGE_EXT.test(s) || FONT_EXT.test(s))) {
        addMedia(s, nested ? `element-${key}` : key, null);
      }
      if (/^resolution$/i.test(key)) {
        const r = s.match(/^(\d{3,5})\s*[x×]\s*(\d{3,5})$/i);
        if (r) out.resolution = { width: Number(r[1]), height: Number(r[2]) };
      }
      // Durasi ISO 8601 (JSON-LD)
      if (atRoot && /^duration$/i.test(key)) {
        const t = s.match(/^PT(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?$/);
        if (t && (t[1] || t[2])) out.scalars.duration = Number(t[1] || 0) * 60 + Number(t[2] || 0);
      }
      if (atRoot && /^(aspect_?ratio|ratio)$/i.test(key) && /^\d{1,2}\s*:\s*\d{1,2}$/.test(s)) out.scalars.aspectRatio = s.replace(/\s+/g, '');
    } else if (atRoot && typeof val === 'number' && Number.isFinite(val)) {
      if (/^(duration_?seconds|duration_s)$/i.test(key)) out.scalars.duration = val;
      else if (/^slots$/i.test(key) && Number.isInteger(val) && val > 0) out.scalars.photoCount = val; // jumlah, bukan struktur
      else if (/^(duration_?ms)$/i.test(key)) out.scalars.duration = val / 1000;
      else if (/^(photo_?count|slot_?count|clip_?count)$/i.test(key)) out.scalars.photoCount = Math.round(val);
    }
  };

  let nodes = 0;
  const visit = (key, val, path, depth) => {
    if (nodes++ > MAX_WALK_NODES || depth > MAX_DEPTH) return;
    if (key != null && EXCLUDE_KEYS.test(String(key))) return;
    // Objek template LAIN yang tersarang tidak boleh ikut terbaca.
    if (depth > 0 && isObj(val) && idOf(val) != null && String(idOf(val)) !== id && val.title && (val.slug || val.aspectRatio || val.category)) return;
    const p = key != null ? path.concat(String(key)) : path;
    if (key != null && !/^\d+$/.test(String(key))) classify(String(key), val, p.join('.'), depth);
    if (val && typeof val === 'object') {
      if (Array.isArray(val)) val.forEach((v, i) => visit(null, v, p.concat(`[${i}]`), depth + 1));
      else for (const [k, v] of Object.entries(val)) visit(k, v, p, depth + 1);
    }
  };
  for (const s of scopes) visit(null, s.data, [], 0);

  return out;
}

/* --------------------------- PARSER: HALAMAN DETAIL --------------------- */

const SKIP_SECTION = /serupa|similar|related|lainnya|rekomendasi/i;
const SECTION_PATTERNS = {
  transitions: /transisi|transition/i,
  effects: /efek|effect/i,
  animations: /animasi|animation/i,
};

/** Ambil daftar item di bawah heading yang cocok (hanya jika heading itu memang ada di HTML). */
function extractHtmlSections($, $main) {
  const result = { transitions: [], effects: [], animations: [] };
  $main.find('h2, h3, h4, h5, h6, dt').each((_, el) => {
    const $h = $(el);
    const title = clean($h.text());
    if (!title || SKIP_SECTION.test(title)) return;
    for (const [key, re] of Object.entries(SECTION_PATTERNS)) {
      if (!re.test(title)) continue;
      const items = [];
      let $n = $h.next();
      let guard = 0;
      while ($n.length && guard++ < 6 && !$n.is('h1, h2, h3, h4, h5, h6, dt')) {
        $n.find('li').each((__, li) => { const t = clean($(li).text()); if (t) items.push(t); });
        if ($n.is('li')) { const t = clean($n.text()); if (t) items.push(t); }
        if ($n.is('dd') || $n.is('p')) { const t = clean($n.text()); if (t) items.push(t); }
        $n = $n.next();
      }
      for (const name of items.slice(0, 50)) {
        result[key].push({ name, type: null, startTime: null, endTime: null, duration: null, source: `html:${title}`, raw: null });
      }
    }
  });
  return result;
}

function mergeItems(primary, secondary) {
  const seen = new Set(primary.map((i) => String(i.name || '').toLowerCase()).filter(Boolean));
  const exact = new Set();
  const out = primary.filter((i) => {
    const key = JSON.stringify([i.id, i.assetUrl, i.x, i.y, i.name, i.type, i.index, i.startTime, i.endTime, i.duration, i.text, i.raw]);
    return !exact.has(key) && !!exact.add(key);
  });
  for (const it of secondary) {
    const k = String(it.name || '').toLowerCase();
    if (k && seen.has(k)) continue;
    if (k) seen.add(k);
    out.push(it);
  }
  return out.slice(0, MAX_ITEMS);
}

function detectPlatform(category, hint, description) {
  if (category) {
    if (/capcut/i.test(category)) return { platform: 'CapCut', source: 'category' };
    if (/alight/i.test(category)) return { platform: 'Alight Motion', source: 'category' };
  }
  if (hint) return { platform: hint, source: 'listing' };
  if (description) {
    if (/capcut/i.test(description)) return { platform: 'CapCut', source: 'description' };
    if (/alight motion/i.test(description)) return { platform: 'Alight Motion', source: 'description' };
  }
  return { platform: null, source: null };
}

function aspectInfo(ratio) {
  const m = ratio && String(ratio).match(/^(\d{1,2}):(\d{1,2})$/);
  if (!m) return null;
  const w = parseInt(m[1], 10);
  const h = parseInt(m[2], 10);
  if (!w || !h) return null;
  return {
    width: w,
    height: h,
    value: Math.round((w / h) * 10000) / 10000,
    orientation: w > h ? 'landscape' : w < h ? 'portrait' : 'square',
  };
}

const SOURCE_HOSTS = /capcut\.com|alightmotion\.com|alight\.link|tiktok\.com|youtube\.com|youtu\.be/i;
const hostOf = (url) => { try { return new URL(url).hostname; } catch { return ''; } };
const sourceType = (url) =>
  /capcut/i.test(url) ? 'capcut' : /alight/i.test(url) ? 'alight-motion' : /tiktok/i.test(url) ? 'tiktok' : /youtu/i.test(url) ? 'youtube' : 'other';

/** Parse halaman detail /id/t/{id}. */
function parseDetail($, pageUrl, id, platformHint) {
  const meta = (sel) => clean($(sel).attr('content'));
  const ogTitle = meta('meta[property="og:title"]') || clean($('title').text());
  const description = meta('meta[name="description"]') || meta('meta[property="og:description"]');

  // Format judul aktual: "{Nama} | {Kategori} | Template Viral"
  let titlePart = null;
  let category = null;
  if (ogTitle) {
    const parts = ogTitle.split('|').map((s) => s.trim()).filter(Boolean);
    if (parts.length >= 3 && /template viral/i.test(parts[parts.length - 1])) {
      titlePart = parts.slice(0, parts.length - 2).join(' | ');
      category = parts[parts.length - 2];
    } else if (parts.length) {
      titlePart = parts[0];
    }
  }

  const $main = $('main').length ? $('main').first() : $('body');
  const name = clean($main.find('h1').first().text()) || clean($('h1').first().text()) || titlePart;

  // Format deskripsi aktual: "... (3 foto, 15 detik, 9:16). ..."
  let photoCount = null, duration = null, aspectRatio = null;
  const fieldSource = { duration: null, aspectRatio: null, photoCount: null };
  if (description) {
    const full = description.match(/\((\d+)\s*(?:foto|klip|clips?)\s*,\s*(\d+(?:[.,]\d+)?)\s*detik\s*,\s*(\d{1,2}\s*:\s*\d{1,2})\s*\)/i);
    if (full) {
      photoCount = parseInt(full[1], 10);
      duration = parseFloat(full[2].replace(',', '.'));
      aspectRatio = full[3].replace(/\s+/g, '');
    } else {
      const p = description.match(/(\d+)\s*(?:foto|klip)/i);
      const d = description.match(/(\d+(?:[.,]\d+)?)\s*detik/i);
      const r = description.match(/\b(9:16|16:9|1:1|4:5|5:4|3:4|4:3|2:3|3:2|21:9)\b/);
      if (p) photoCount = parseInt(p[1], 10);
      if (d) duration = parseFloat(d[1].replace(',', '.'));
      if (r) aspectRatio = r[1];
    }
    if (photoCount != null) fieldSource.photoCount = 'description';
    if (duration != null) fieldSource.duration = 'description';
    if (aspectRatio != null) fieldSource.aspectRatio = 'description';
  }

  // Data tertanam (JSON) — hanya untuk melengkapi yang belum ada & metadata editor
  const roots = collectEmbeddedData($);
  const st = extractStructured(roots, id, pageUrl);
  if (validDuration(st.scalars.duration) != null) { duration = st.scalars.duration; fieldSource.duration = 'site-data'; } // data halaman lebih presisi daripada deskripsi
  if (aspectRatio == null && st.scalars.aspectRatio) { aspectRatio = st.scalars.aspectRatio; fieldSource.aspectRatio = 'site-data'; }
  if (photoCount == null && st.scalars.photoCount != null) { photoCount = st.scalars.photoCount; fieldSource.photoCount = 'site-data'; }

  // Nilai di luar batas wajar dibuang, bukan dipakai.
  duration = validDuration(duration);
  aspectRatio = validRatio(aspectRatio);
  photoCount = validCount(photoCount);
  if (duration == null) fieldSource.duration = null;
  if (aspectRatio == null) fieldSource.aspectRatio = null;
  if (photoCount == null) fieldSource.photoCount = null;

  // Isolasi: buang navigasi dan blok "template serupa" sebelum membaca media/teks,
  // agar video/audio milik template lain tidak ikut.
  const $own = $main.clone();
  $own.find('header, footer, nav, aside').remove();
  $own.find('section').filter((_, el) => {
    const $s = $(el);
    return !$s.find('h1').length && SKIP_SECTION.test($s.find('h2, h3').first().text());
  }).remove();
  $own.find('a[href]').filter((_, a) => {
    const url = absUrl($(a).attr('href'), pageUrl);
    const m = url && isInternal(url) && new URL(url).pathname.replace(/\/+$/, '').match(DETAIL_RE);
    return !!m && m[1] !== id;
  }).remove();

  // Bagian HTML (transisi/efek/animasi) — hanya jika heading-nya benar-benar ada
  const sec = extractHtmlSections($, $own);

  // Filter aktual dari link "… 3 foto lainnya", "… 9:16", dst.
  const filters = new Set();
  $main.find('a[href]').each((_, el) => {
    const url = absUrl($(el).attr('href'), pageUrl);
    if (!url || !isInternal(url)) return;
    const m = new URL(url).pathname.replace(/\/+$/, '').match(LISTING_RE);
    if (m && m[2]) filters.add(m[2]);
  });

  // Link sumber eksternal (di luar header/footer/nav) + data JSON dalam scope template
  const sourceLinks = [];
  const seenSrc = new Set();
  const addSource = (url, via) => {
    const abs = absUrl(url, pageUrl);
    if (!abs || isInternal(abs) || seenSrc.has(abs) || !SOURCE_HOSTS.test(hostOf(abs))) return;
    seenSrc.add(abs);
    sourceLinks.push({ url: abs, type: sourceType(abs), via });
  };
  $own.find('a[href]').each((_, el) => {
    if ($(el).closest('header, footer, nav').length) return;
    addSource($(el).attr('href'), 'anchor');
  });
  $own.find('[data-url], [data-href], [data-src], [data-link], [data-share-url]').each((_, el) => {
    if ($(el).closest('header, footer, nav').length) return;
    for (const a of ['data-url', 'data-href', 'data-link', 'data-share-url']) addSource($(el).attr(a), 'data-attribute');
  });
  if (st.scoped) {
    const stack = [];
    for (const r of roots) { const hit = findNodeById(r.data, id); if (hit) stack.push(hit); }
    let n = 0;
    while (stack.length && n++ < MAX_WALK_NODES) {
      const cur = stack.pop();
      if (typeof cur === 'string') addSource(cur, 'site-data');
      else if (cur && typeof cur === 'object') {
        for (const [k, v] of Array.isArray(cur) ? cur.entries() : Object.entries(cur)) {
          if (!Array.isArray(cur) && EXCLUDE_KEYS.test(String(k))) continue;
          stack.push(v);
        }
      }
    }
  }

  // Media & preview dari HTML (hanya URL yang dicatat — tidak ada unduhan)
  const media = [];
  const mediaSeen = new Set();
  const addMedia = (url, type, role, extra) => {
    const abs = absUrl(url, pageUrl);
    if (!abs || mediaSeen.has(`${role}|${abs}`)) return;
    mediaSeen.add(`${role}|${abs}`);
    media.push({ type, role, url: abs, order: null, ...(extra || {}), source: 'html' });
  };

  const ogImage = meta('meta[property="og:image"]');
  if (ogImage) addMedia(ogImage, 'image', 'cover');
  for (const p of ['og:video', 'og:video:url', 'og:video:secure_url']) {
    const v = meta(`meta[property="${p}"]`);
    if (v) addMedia(v, 'video', 'preview', { mimeType: meta('meta[property="og:video:type"]') || undefined });
  }
  const ogAudio = meta('meta[property="og:audio"]');
  if (ogAudio) addMedia(ogAudio, 'audio', 'audio');

  const size = (w, h) => (Number(w) > 0 && Number(h) > 0 ? { width: Number(w), height: Number(h) } : null);
  let resolution = st.resolution || size(meta('meta[property="og:video:width"]'), meta('meta[property="og:video:height"]'));

  $own.find('video').each((_, el) => {
    const $v = $(el);
    const poster = $v.attr('poster');
    if (poster) addMedia(poster, 'image', 'poster');
    if ($v.attr('src')) addMedia($v.attr('src'), 'video', 'preview');
    $v.find('source[src]').each((__, s) => {
      addMedia($(s).attr('src'), 'video', 'preview', { mimeType: clean($(s).attr('type')) || undefined });
    });
  });
  $own.find('audio').each((_, el) => {
    const $a = $(el);
    if ($a.attr('src')) addMedia($a.attr('src'), 'audio', 'audio');
    $a.find('source[src]').each((__, s) => addMedia($(s).attr('src'), 'audio', 'audio'));
  });
  $own.find('iframe[src]').each((_, el) => {
    const src = $(el).attr('src');
    if (src && !/^about:/.test(src)) addMedia(src, 'embed', 'embed');
  });
  $own.find('img').each((_, el) => {
    const $i = $(el);
    if ($i.closest('a').filter((__, a) => DETAIL_RE.test(new URL(absUrl($(a).attr('href'), pageUrl) || pageUrl).pathname.replace(/\/+$/, ''))).length) return; // gambar kartu "serupa"
    if ($i.closest('header, footer, nav').length) return;
    const src = pickImg($i, pageUrl);
    if (!src || /\/brand\/|logo|icon|avatar|\.svg(\?|$)/i.test(src)) return;
    addMedia(src, 'image', 'content-image', { alt: clean($i.attr('alt')) || undefined });
  });

  // Gabungkan media dari JSON (tanpa duplikat URL)
  for (const m of st.media) {
    if (!mediaSeen.has(`${m.role}|${m.url}`) && media.length < MAX_ITEMS) {
      mediaSeen.add(`${m.role}|${m.url}`);
      media.push(m);
    }
  }
  for (const u of st.previewUrls) {
    const abs = absUrl(u, pageUrl);
    if (abs && !mediaSeen.has(`preview|${abs}`)) {
      mediaSeen.add(`preview|${abs}`);
      media.push({ type: guessMediaType(abs, 'video') || 'video', role: 'preview', url: abs, order: null, source: 'json' });
    }
  }

  const firstVideo = media.find((m) => /preview|^videourl$|^contenturl$/i.test(m.role) && m.type === 'video');
  const poster = media.find((m) => m.role === 'poster');
  const embed = media.find((m) => m.type === 'embed' && SOURCE_HOSTS.test(hostOf(m.url))); // iframe iklan bukan preview
  const preview = {
    available: !!(firstVideo || embed),
    videoUrl: firstVideo ? firstVideo.url : null,
    posterUrl: poster ? poster.url : null,
    coverUrl: absUrl(ogImage, pageUrl),
    embedUrl: embed ? embed.url : null,
  };

  const plat = detectPlatform(category, platformHint, description);

  // Template serupa (hanya di area konten utama)
  const self = new URL(pageUrl).pathname.replace(/\/+$/, '');
  const related = parseTemplateLinks($, pageUrl, $main).filter((t) => new URL(t.url).pathname !== self);

  // JSON-LD ringkas (jika ada dan kecil)
  const jsonLd = roots.filter((r) => r.source === 'json-ld').map((r) => capRaw(r.data)).filter(Boolean);

  const dataSources = ['html-meta'];
  for (const s of new Set(roots.map((r) => r.source))) dataSources.push(s);
  if (sec.transitions.length || sec.effects.length || sec.animations.length) dataSources.push('html-section');

  // Satu entri per URL; peran tambahan disimpan di "roles".
  const byUrl = new Map();
  for (const m of media) {
    const prev = byUrl.get(m.url);
    if (!prev) byUrl.set(m.url, { ...m, roles: [m.role] });
    else {
      if (!prev.roles.includes(m.role)) prev.roles.push(m.role);
      for (const [k, v] of Object.entries(m)) if (prev[k] == null && v != null) prev[k] = v;
    }
  }

  const ldAuthor = roots.filter((r) => r.source === 'json-ld')
    .flatMap((r) => [].concat(r.data && r.data['@graph'] ? r.data['@graph'] : r.data))
    .filter((o) => isObj(o) && /VideoObject|CreativeWork/.test(String(o['@type'])))
    .flatMap((o) => [].concat(o.author || []))
    .map((a) => validText(isObj(a) ? a.name : a)).find(Boolean);

  return {
    creator: st.scalars.creator || ldAuthor || meta('meta[name="author"]') || null,
    frameRate: st.scalars.frameRate || null,
    filterItems: st.filters,
    fonts: st.fonts,
    audioItems: st.audio,
    textElements: st.textElements,
    layers: st.layers,
    timeline: st.timeline,
    resolution,
    name,
    category,
    platform: plat.platform,
    platformSource: plat.source,
    description,
    thumbnail: absUrl(ogImage, pageUrl),
    canonicalUrl: absUrl($('link[rel="canonical"]').attr('href'), pageUrl),
    photoCount,
    duration,
    aspectRatio,
    fieldSource,
    filters: [...filters],
    sourceLinks,
    media: [...byUrl.values()],
    preview,
    transitions: mergeItems(st.transitions, sec.transitions),
    effects: mergeItems(st.effects, sec.effects),
    animations: mergeItems(st.animations, sec.animations),
    structure: st.structure,
    siteSlots: st.slots,
    sitePlaceholders: st.placeholders,
    siteClips: st.clips,
    dataSources,
    jsonLd: jsonLd.length ? jsonLd : null,
    related,
  };
}

/* ---------------------------------- STORE ------------------------------- */

const templates = new Map(); // id -> record (anti duplikat berdasarkan ID)

function upsert(p) {
  let t = templates.get(p.id);
  if (!t) {
    t = {
      id: p.id, url: p.url, name: null, listThumbnail: null, platformHint: null,
      filters: [], listedIn: [], relatedIds: [], detail: null, detailScraped: false,
    };
    templates.set(p.id, t);
  }
  for (const k of ['name', 'listThumbnail', 'platformHint']) if (p[k] && !t[k]) t[k] = p[k];
  for (const k of ['filters', 'listedIn', 'relatedIds']) {
    if (p[k] && p[k].length) t[k] = [...new Set([...t[k], ...p[k]])];
  }
  return t;
}

const assetStatus = new Map(); // url -> true | false | null (tidak dapat dipastikan)

const NON_VISUAL = /text|caption|subtitle|audio|music|sound|effect|transition|filter|animation|font/i;
const MEDIA_TYPE = /^(image|photo|video|media|foto|gambar)([-_ ]?(slot|clip|layer|placeholder))?$/i;
const TIMELINE_PATH = /(^|\.)(timeline|tracks?|sequence|segments|scenes|composition|layers?)(\.|\[|$)/i;

const isYes = (v) => v === true || v === 'true';
const isNo = (v) => v === false || v === 'false';
const isVisual = (i) => !NON_VISUAL.test(`${i.type || ''}`) && !/(^|\.)(audios?|texts?|captions)(\.|\[|$)/i.test(i.source || '');
const fits = (t, total) => !!t && t.valid && (total == null || t.end <= total + 0.5);

/** Timeline dinyatakan ada hanya jika elemen visual bertiming ditemukan dan SEMUA timing-nya sah. */
function validateTimeline(r) {
  const nested = [...(r.clips || []), ...(r.siteSlots || []), ...(r.placeholders || [])]
    .filter((i) => TIMELINE_PATH.test(i.source || ''));
  const declared = [...(r.layers || []), ...(r.timeline || []), ...nested].filter((i) => i.timing);
  const invalid = declared.filter((i) => !fits(i.timing, r.duration));
  const visual = declared.filter((i) => fits(i.timing, r.duration) && isVisual(i));
  const elements = [...new Map(visual.map((i) => [JSON.stringify([i.id, i.type, i.assetUrl, i.name, i.timing.start, i.timing.end]), i])).values()];
  return { available: elements.length > 0 && !invalid.length, elements, invalid: invalid.length };
}

/** Bukti bahwa elemen ini media visual: tipe media, atau asset gambar/video. */
const isMediaElement = (i) => isVisual(i) && !i.text && (i.type
  ? MEDIA_TYPE.test(i.type)
  : typeof i.assetUrl === 'string' && (IMAGE_EXT.test(i.assetUrl) || VIDEO_EXT.test(i.assetUrl)));

/**
 * Slot pengganti yang valid harus punya SEMUA bukti ini:
 *  1. ditandai eksplisit replaceable / isReplaceable / isPlaceholder = true
 *     (nama properti "slots"/"placeholders" saja bukan bukti),
 *  2. terbukti media visual (sendiri atau elemen timeline ber-id sama),
 *  3. punya posisi waktu sah (sendiri atau dari elemen timeline tersebut).
 * Id yang di tempat lain ditandai replaceable=false ditolak.
 */
function findReplaceableSlots(r, timeline) {
  const all = [r.siteSlots, r.placeholders, r.clips, r.layers, r.timeline].flatMap((l) => l || []);
  const denied = new Set(all.filter((i) => isNo(i.replaceable) && i.id != null).map((i) => String(i.id)));
  const found = new Map();
  for (const i of all) {
    if (!isYes(i.replaceable) || !isVisual(i) || i.text) continue;
    if (i.id != null && denied.has(String(i.id))) continue;
    if (i.type && !MEDIA_TYPE.test(i.type)) continue;
    const link = i.id == null ? null : timeline.elements.find((e) => [e.id, e.raw && e.raw.slotId, e.raw && e.raw.placeholderId]
      .some((x) => x != null && String(x) === String(i.id)));
    if (!isMediaElement(i) && !(link && isMediaElement(link))) continue;
    const t = i.timing || (link && link.timing);
    if (!fits(t, r.duration)) continue;
    const key = i.id != null ? `id:${i.id}` : `${i.source}|${i.index}`;
    if (found.has(key)) continue;
    const n = found.size;
    const order = toNum(i.index) != null ? toNum(i.index) : n;
    found.set(key, {
      id: i.id != null ? i.id : null,
      index: order,
      order,
      type: i.type || (link && link.type) || null,
      startTime: t.start,
      endTime: t.end,
      duration: Math.round((t.end - t.start) * 1000) / 1000,
      replaceable: true,
      transition: null,
      effect: null,
      crop: null,
      source: i.source,
    });
  }
  return [...found.values()];
}

/** Status editable berdasarkan bukti; preview video tidak dihitung sebagai data project. */
function classifyEditability(r, scraped) {
  const timeline = scraped ? validateTimeline(r) : { available: false, elements: [], invalid: 0 };
  const slots = scraped ? findReplaceableSlots(r, timeline) : [];
  const size = (k) => (r[k] || []).length;
  const evidence = {
    layers: size('layers'),
    timelineItems: size('timeline'),
    timedElements: timeline.elements.length,
    timedMediaElements: timeline.elements.filter(isMediaElement).length,
    invalidTimings: timeline.invalid,
    clips: size('clips'),
    placeholders: size('placeholders'),
    declaredSlots: size('siteSlots'),
    replaceableSlots: slots.length,
    textElements: size('textElements'),
    effects: size('effects'),
    transitions: size('transitions'),
    animations: size('animations'),
    previewVideo: !!(r.previewInfo ? r.previewInfo.available : r.preview),
    sources: [...new Set([...timeline.elements, ...slots].map((i) => i.source))].slice(0, 20),
  };
  const out = (status, ...reason) => ({ status, reason, evidence, slots, timeline });

  if (!scraped) return out('not_editable', 'Halaman detail tidak berhasil diambil');
  const lacking = [];
  if (validDuration(r.duration) == null) lacking.push('durasi total tidak ditemukan');
  if (validRatio(r.aspectRatio) == null) lacking.push('rasio video tidak ditemukan');
  if (!timeline.available) lacking.push(timeline.invalid ? 'timeline memiliki timing tidak valid' : 'tidak ada timeline bertiming');
  if (timeline.available && !evidence.timedMediaElements) lacking.push('timeline tidak berisi elemen media bertimed');
  if (!slots.length) lacking.push('tidak ada slot media pengganti yang terbukti');
  if (!lacking.length) return out('editable', 'Durasi, rasio, timeline bertiming, dan slot pengganti valid ditemukan');
  if (timeline.available || slots.length) return out('partially_editable', 'Sebagian struktur ditemukan', ...lacking);
  if (evidence.previewVideo) return out('not_editable', 'Hanya preview hasil akhir; bukan file project', ...lacking);
  return out('not_editable', 'Struktur penting tidak tersedia', ...lacking);
}

/** Bentuk akhir yang konsisten untuk integrasi editor video. */
function buildRecord(t) {
  const d = t.detail;
  const platform = (d && d.platform) || t.platformHint || null;
  const duration = d ? validDuration(d.duration) : null;
  const aspectRatio = d ? validRatio(d.aspectRatio) : null;
  const photoCount = d ? validCount(d.photoCount) : null;
  const clean_ = (list) => sanitizeItems(list, t.url);
  const transitions = clean_(d && d.transitions);
  const effects = clean_(d && d.effects);
  const animations = clean_(d && d.animations);
  const media = ((d && Array.isArray(d.media)) ? d.media : [])
    .filter(isObj)
    .map((m) => ({ ...m, url: validUrl(m.url, t.url) }))
    .filter((m) => m.url);
  const structure = d && d.structure && d.structure.data && typeof d.structure.data === 'object' ? d.structure : null;
  const rawPreview = (d && d.preview) || {};
  const preview = {
    videoUrl: validUrl(rawPreview.videoUrl, t.url),
    posterUrl: validUrl(rawPreview.posterUrl, t.url),
    coverUrl: validUrl(rawPreview.coverUrl, t.url),
    embedUrl: validUrl(rawPreview.embedUrl, t.url),
  };
  preview.available = !!(preview.videoUrl || preview.embedUrl);

  const uniq = (list) => mergeItems(clean_(list), []);
  const textElements = uniq(d && d.textElements);
  const layers = uniq(d && d.layers);
  const timeline = uniq(d && d.timeline);
  const clips = uniq(d && d.siteClips);
  const placeholders = uniq(d && d.sitePlaceholders);
  const siteSlots = uniq(d && d.siteSlots);
  const resolution = d ? validResolution(d.resolution) : null;
  const thumbnail = validUrl(d && d.thumbnail, t.url) || validUrl(t.listThumbnail, t.url);
  const previewUrl = preview.videoUrl || null;
  const count = (type) => media.filter((m) => m.type === type).length;

  const record = {
    id: t.id,
    title: validText(d && d.name) || validText(t.name),
    name: validText(d && d.name) || validText(t.name),
    platform,
    category: d ? validText(d.category) : null,
    thumbnail,
    cover: preview.coverUrl || preview.posterUrl || null,
    url: t.url,
    description: d ? validText(d.description) : null,
    preview: previewUrl,
    previewInfo: preview,
    duration,
    aspectRatio,
    resolution,
    mediaCount: {
      declaredPhotos: photoCount,
      images: count('image'),
      videos: count('video'),
      audios: count('audio'),
    },
    media,
    textElements,
    effects,
    transitions,
    animations,
    layers,
    timeline,
    editable: false,
    creator: d ? validText(d.creator) : null,
    frameRate: d ? validFrameRate(d.frameRate) : null,
    fonts: d && Array.isArray(d.fonts) ? d.fonts.filter((f) => isObj(f) && validText(f.name)) : [],
    filters: uniq(d && d.filterItems),
    sourceLinks: d && Array.isArray(d.sourceLinks) ? d.sourceLinks.filter((l) => isObj(l) && validUrl(l.url, t.url)) : [],
    metadata: {
      duration,
      aspectRatio,
      aspectRatioInfo: aspectInfo(aspectRatio),
      photoCount,
      transitions,
      effects,
      animations,
      media,
      structure,
    },
    editor: {
      requirements: { photoCount, aspectRatio, duration },
      slots: [],
      slotsSource: null,
      clips,
      placeholders,
      declaredSlots: siteSlots,
      photoSlotHints: Array.from({ length: photoCount || 0 }, (_, i) => ({
        index: i + 1, type: 'photo', replaceable: false, source: 'derived-from-photoCount',
      })),
      timeline: [],
      timelineAvailable: false,
      previewAvailable: preview.available,
      missing: [],
    },
    scrape: {
      platformSource: d ? d.platformSource : t.platformHint ? 'listing' : null,
      fieldSource: d ? d.fieldSource : null,
      dataSources: d ? d.dataSources : [],
      filters: t.filters.concat(d ? d.filters : []).filter((v, i, a) => a.indexOf(v) === i),
      listedIn: t.listedIn,
      relatedIds: t.relatedIds,
      canonicalUrl: d ? d.canonicalUrl : null,
      detailScraped: t.detailScraped,
      jsonLd: d ? d.jsonLd : null,
    },
  };
  const required = ['title', 'category', 'thumbnail', 'cover', 'preview', 'duration', 'aspectRatio', 'resolution',
    'media', 'textElements', 'effects', 'transitions', 'animations', 'layers', 'timeline'];
  required.push('creator', 'frameRate', 'fonts', 'filters');

  // Aset: semua URL media/font, satu entri per URL
  record.assets = media.map((m) => ({
    type: m.type, url: m.url, roles: m.roles || [m.role],
    accessible: assetStatus.has(m.url) ? assetStatus.get(m.url) : null,
  }));
  // Audio: elemen audio dari struktur + file audio (timing/volume null jika tidak ada)
  const audioItems = uniq([
    ...((d && d.audioItems) || []),
    ...[...layers, ...timeline].filter((i) => /audio|music/i.test(i.type || '')),
  ]);
  const known = new Set(audioItems.map((i) => absUrl(i.assetUrl, t.url)).filter(Boolean));
  record.audio = audioItems.concat(media.filter((m) => m.type === 'audio' && !known.has(m.url))
    .map((m) => ({ assetUrl: m.url, startTime: null, endTime: null, duration: null, volume: null, source: m.source })));

  const verdict = classifyEditability({ ...record, siteSlots, placeholders, clips }, t.detailScraped && !!d);
  record.editableStatus = verdict.status;
  record.editable = verdict.status === 'editable';
  record.editabilityReason = verdict.reason;
  record.editabilityEvidence = verdict.evidence;
  record.replaceableSlots = verdict.slots;

  // Satu sumber kebenaran: editor, metadata, dan status memakai hasil validasi yang sama.
  record.editor.slots = verdict.slots;
  record.editor.slotsSource = verdict.slots.length ? 'site-structure' : null;
  record.editor.timelineAvailable = verdict.timeline.available;
  record.editor.timeline = verdict.timeline.available ? verdict.timeline.elements : [];
  record.metadata.editableStatus = verdict.status;
  record.metadata.slotCounts = {
    clips: clips.length, placeholders: placeholders.length, declaredSlots: siteSlots.length, replaceable: verdict.slots.length,
  };
  const missing = Object.entries({
    duration: duration != null, aspectRatio: aspectRatio != null, photoCount: photoCount != null,
    previewVideo: preview.available, transitions: transitions.length, effects: effects.length,
    animations: animations.length, structure: !!structure, timeline: verdict.timeline.available,
    replaceableSlots: verdict.slots.length,
  }).filter(([, ok]) => !ok).map(([k]) => k);
  record.editor.missing = missing;

  required.push('assets', 'audio', 'replaceableSlots');
  record.missingFields = required.filter((k) => record[k] == null || (Array.isArray(record[k]) && !record[k].length));
  record.missingData = record.missingFields;
  return record;
}

/* --------------------------------- CRAWL -------------------------------- */

async function crawlListings() {
  const queue = CONFIG.startUrls.map(normalizeInternal);
  const queued = new Set(queue);
  const visited = new Set();
  let first = true;

  for (let i = 0; i < queue.length && visited.size < CONFIG.maxListPages && !rateLimited; i++) {
    const url = queue[i];
    if (visited.has(url)) continue;
    visited.add(url);

    if (!first) await politeDelay();
    first = false;

    log(`Daftar [${visited.size}] ${url}`);
    const html = await fetchHtml(url);
    if (!html) continue;

    let $;
    let cards;
    try {
      $ = cheerio.load(html);
      cards = parseTemplateLinks($, url);
    } catch (e) {
      noteError(url, `gagal parsing daftar: ${e.message}`);
      continue;
    }
    const ctx = listingContext(url);
    let added = 0;
    for (const c of cards) {
      if (!templates.has(c.id)) added++;
      upsert({
        id: c.id,
        url: c.url,
        name: c.name,
        listThumbnail: c.listThumbnail,
        platformHint: ctx.platformHint,
        filters: ctx.filter ? [ctx.filter] : [],
        listedIn: [url],
      });
    }
    log(`  ${cards.length} kartu ditemukan, ${added} baru`);

    let nextPages = [];
    try {
      nextPages = parseListingLinks($, url);
    } catch (e) {
      noteError(url, `gagal membaca tautan halaman: ${e.message}`);
    }
    for (const next of nextPages) {
      if (!queued.has(next)) { queued.add(next); queue.push(next); }
    }
  }
  if (queue.length > visited.size) truncated = true;
  if (queue.length > visited.size && !rateLimited) log(`Batas ${CONFIG.maxListPages} halaman daftar tercapai, sisa antrean dilewati.`);
}

/** Temukan template tambahan dari sitemap publik. */
async function crawlSitemaps() {
  const queue = [...new Set([...robotsSitemaps, `${CONFIG.baseUrl}/sitemap.xml`])].filter(isInternal);
  let added = 0;
  for (let i = 0; i < queue.length && i < CONFIG.maxSitemaps && !rateLimited; i++) {
    await politeDelay();
    const xml = await fetchHtml(queue[i]);
    if (!xml) continue;
    try {
      const $ = cheerio.load(xml, { xmlMode: true });
      $('loc').each((_, el) => {
        const url = absUrl($(el).text().trim(), queue[i]);
        if (!url || !isInternal(url)) return;
        const path = new URL(url).pathname.replace(/\/+$/, '');
        if (/\.xml$/i.test(path)) { if (!queue.includes(url)) queue.push(url); return; }
        const m = path.match(DETAIL_RE);
        if (!m || !path.startsWith(`${CONFIG.localePrefix}/`)) return;
        if (!templates.has(m[1])) { added++; upsert({ id: m[1], url: normalizeInternal(url) }); }
      });
    } catch (e) {
      noteError(queue[i], `gagal parsing sitemap: ${e.message}`);
    }
  }
  if (queue.length > CONFIG.maxSitemaps) truncated = true;
  log(`Sitemap: ${added} template tambahan`);
}

async function crawlDetails() {
  const pending = [];
  const queued = new Set();
  const enqueue = (id) => { if (!queued.has(id)) { queued.add(id); pending.push(id); } };
  for (const id of templates.keys()) enqueue(id);

  let count = 0;
  for (let i = 0; i < pending.length && !rateLimited; i++) {
    if (count >= CONFIG.detailLimit) {
      truncated = true;
      log(`Batas --limit=${CONFIG.detailLimit} tercapai.`);
      break;
    }
    const t = templates.get(pending[i]);
    count++;

    await politeDelay();
    log(`Detail [${count}/${pending.length}] ${t.url}`);
    const html = await fetchHtml(t.url, (final) => {
      const m = new URL(final).pathname.replace(/\/+$/, '').match(DETAIL_RE);
      return !!m && m[1] === t.id;
    });
    if (!html) continue;

    let d;
    try {
      d = parseDetail(cheerio.load(html), t.url, t.id, t.platformHint);
    } catch (e) {
      noteError(t.url, `gagal parsing: ${e.message}`);
      continue;
    }
    if (!d.name && !d.description && !d.thumbnail) {
      noteError(t.url, 'halaman tanpa judul/deskripsi/gambar; tidak dianggap berhasil');
      continue;
    }
    t.detail = d;
    t.detailScraped = true;
    if (d.name) t.name = d.name;
    if (d.related.length) t.relatedIds = [...new Set([...t.relatedIds, ...d.related.map((r) => r.id)])];

    if (CONFIG.followRelated) {
      for (const r of d.related) {
        if (!templates.has(r.id)) {
          upsert({ id: r.id, url: r.url, name: r.name, listThumbnail: r.listThumbnail });
          enqueue(r.id);
        }
      }
    }
    d.related = undefined; // lepas memori; yang dibutuhkan sudah ada di relatedIds
  }
}

const PRIVATE_HOST = /^(localhost$|0\.|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|\[)/i;

/**
 * HEAD dulu; jika tidak meyakinkan, GET "Range: bytes=0-0" lalu koneksi langsung ditutup.
 * true = terbukti bisa diakses, false = GET 404/410 (tidak ada), null = tidak dapat dipastikan
 * (termasuk 401/403: bisa jadi proteksi hotlink/bot, bukan aset rusak).
 */
async function probeAsset(url) {
  const opts = () => ({
    signal: AbortSignal.timeout(CONFIG.timeoutMs),
    beforeRedirect: (o) => {
      if (PRIVATE_HOST.test(hostOf(o.href)) || (isInternal(o.href) && !robotsAllows(o.href))) throw new Error('redirect ditolak');
    },
  });
  // Halaman HTML berstatus 200 (soft-404) bukan bukti aset tersedia.
  const good = (res) => res.status >= 200 && res.status < 300 && !/text\/html/i.test(String((res.headers || {})['content-type'] || ''));

  try {
    const head = await client.head(url, opts());
    if (head.status === 429) return { accessible: null, rateLimited: true, detail: 'HTTP 429' };
    if (good(head)) return { accessible: true };
  } catch { /* lanjut ke GET */ }

  await politeDelay();
  let res;
  try {
    res = await client.get(url, { ...opts(), responseType: 'stream', maxContentLength: -1, headers: { Range: 'bytes=0-0' } });
    if (res.status === 429) return { accessible: null, rateLimited: true, detail: 'HTTP 429' };
    if (good(res)) return { accessible: true };
    return { accessible: [404, 410].includes(res.status) ? false : null, detail: `HTTP ${res.status}` };
  } catch (e) {
    return { accessible: null, detail: e.message };
  } finally {
    if (res && res.data && typeof res.data.destroy === 'function') res.data.destroy();
  }
}

async function checkAssets() {
  const urls = [...new Set([...templates.values()].flatMap((t) =>
    ((t.detail && t.detail.media) || []).filter((m) => m && m.type !== 'embed').map((m) => validUrl(m.url, t.url))))].filter(Boolean);
  for (const url of urls.slice(0, CONFIG.maxAssetChecks)) {
    if (rateLimited) break;
    if (isInternal(url) && (!robotsAllows(url) || /^\/api\/(?!t\/\d+\/cover$)/i.test(new URL(url).pathname))) continue; // cover = og:image publik
    if (PRIVATE_HOST.test(hostOf(url))) continue;
    await politeDelay();
    const r = await probeAsset(url);
    assetStatus.set(url, r.accessible);
    if (r.accessible !== true) noteError(url, `cek aset: ${r.detail || 'tidak dapat dipastikan'}`);
    if (r.rateLimited) break; // hanya cek aset yang berhenti; data scraping tetap lengkap
  }
  if (urls.length > CONFIG.maxAssetChecks) log(`Cek aset dibatasi ${CONFIG.maxAssetChecks} dari ${urls.length} URL`);
}

/* --------------------------------- OUTPUT ------------------------------- */

const startedAt = new Date().toISOString();
let emitted = false;

/** Tulis ke stdout dan tunggu sampai terkirim (pipe bersifat asinkron). */
const write = (chunk) => new Promise((resolve, reject) => {
  process.stdout.write(chunk, (err) => (err ? reject(err) : resolve()));
});

async function emit(partial) {
  if (emitted) return;
  emitted = true;

  let list = [];
  for (const t of templates.values()) {
    try {
      const record = buildRecord(t);
      JSON.stringify(record); // pastikan bisa diserialisasi sebelum dihitung
      list.push(record);
    } catch (e) {
      noteError(t.url, `gagal menyusun record: ${e.message}`);
    }
  }
  if (CONFIG.platform) {
    const want = platformName(CONFIG.platform);
    list = list.filter((r) => !r.platform || r.platform === want);
  }

  const byPlatform = {};
  const stats = {
    withDuration: 0, withAspectRatio: 0, withPhotoCount: 0, withPreviewVideo: 0,
    withTransitions: 0, withTextElements: 0, withLayers: 0, withTimeline: 0, editable: 0, withEffects: 0, withAnimations: 0, withStructure: 0, withSourceLinks: 0,
  };
  for (const r of list) {
    const key = r.platform || 'unknown';
    byPlatform[key] = (byPlatform[key] || 0) + 1;
    if (r.metadata.duration != null) stats.withDuration++;
    if (r.metadata.aspectRatio != null) stats.withAspectRatio++;
    if (r.metadata.photoCount != null) stats.withPhotoCount++;
    if (r.previewInfo.available) stats.withPreviewVideo++;
    if (r.metadata.transitions.length) stats.withTransitions++;
    if (r.textElements.length) stats.withTextElements++;
    if (r.layers.length) stats.withLayers++;
    if (r.timeline.length) stats.withTimeline++;
    if (r.editable) stats.editable++;
    if (r.metadata.effects.length) stats.withEffects++;
    if (r.metadata.animations.length) stats.withAnimations++;
    if (r.metadata.structure) stats.withStructure++;
    if (r.sourceLinks.length) stats.withSourceLinks++;
  }

  const result = {
    brand: BRAND,
    source: `${CONFIG.baseUrl}${CONFIG.localePrefix}`,
    schemaVersion: SCHEMA_VERSION,
    units: { duration: 'seconds', timing: 'seconds' },
    partial: !!partial,
    truncated,
    scrapedAt: startedAt,
    finishedAt: new Date().toISOString(),
    total: list.length,
    byPlatform,
    stats,
  };
  // Ringkasan data yang berhasil/gagal diambil (stderr, JSON di stdout tetap bersih)
  result.byEditableStatus = { editable: 0, partially_editable: 0, not_editable: 0 };
  for (const r of list) result.byEditableStatus[r.editableStatus]++;
  log('Status:', JSON.stringify(result.byEditableStatus));
  const missingCount = {};
  for (const r of list) for (const f of r.missingFields) missingCount[f] = (missingCount[f] || 0) + 1;
  result.missingSummary = missingCount;
  log(`Selesai: ${list.length} template, ${errors.length} kegagalan request/parsing`);
  for (const [f, n] of Object.entries(missingCount)) log(`  ${f}: ada ${list.length - n}, kosong ${n}`);
  // Ditulis per template agar RAM hemat dan tidak menabrak batas panjang string.
  const indent = CONFIG.pretty ? 2 : 0;
  await write(`${JSON.stringify(result, null, indent).replace(/\s*}$/, '')},"templates":[`);
  for (let i = 0; i < list.length; i++) await write(`${i ? ',' : ''}\n${JSON.stringify(list[i], null, indent)}`);
  await write(`\n],"errors":${JSON.stringify(errors, null, indent)}}\n`);
}

/* ---------------------------------- MAIN -------------------------------- */

let stopping = false;

/** Keluarkan hasil yang sudah terkumpul, lalu keluar. */
async function shutdown(code, why) {
  if (stopping) return; // sinyal kedua tidak boleh memotong penulisan JSON
  stopping = true;
  rateLimited = true;
  log(`${why}, mengeluarkan hasil parsial...`);
  try {
    await emit(true);
  } catch (e) {
    log('Gagal menulis hasil:', e.message);
  }
  process.exit(code);
}

async function main() {
  process.on('SIGINT', () => shutdown(130, 'Dihentikan pengguna'));
  process.on('SIGTERM', () => shutdown(143, 'Dihentikan sistem'));
  process.on('uncaughtException', (e) => shutdown(1, `Error tak tertangani: ${e.message}`));
  process.on('unhandledRejection', (e) => shutdown(1, `Promise tak tertangani: ${e && e.message}`));
  process.stdout.on('error', (e) => { log('stdout:', e.message); process.exit(1); });

  if (!(await loadRobots())) {
    await emit(true);
    process.exitCode = 1;
    return;
  }
  await crawlListings();
  const enough = templates.size >= CONFIG.detailLimit;
  if (CONFIG.useSitemap && CONFIG.fetchDetails && !CONFIG.platform && !enough) await crawlSitemaps();
  log(`Total template unik ditemukan: ${templates.size}`);

  if (CONFIG.fetchDetails) await crawlDetails();
  if (CONFIG.checkAssets) await checkAssets();
  if (stopping) return;
  if (!templates.size) process.exitCode = 1; // tidak ada hasil = gagal
  await emit(rateLimited);
}

if (require.main === module) {
  main().catch((e) => shutdown(1, `Fatal: ${e && e.stack ? e.stack : e}`));
} else {
  // Hanya untuk pengujian lokal (require); tidak berpengaruh saat dijalankan langsung.
  module.exports = { crawlDetails, classifyEditability, checkAssets, assetStatus, errors, emit, SCHEMA_VERSION, collectEmbeddedData, fetchHtml, client, CONFIG, main, normalizeInternal, parseRobots, robotsAllows, parseDetail, parseListingLinks, parseTemplateLinks, buildRecord, upsert, extractStructured, templates };
}
