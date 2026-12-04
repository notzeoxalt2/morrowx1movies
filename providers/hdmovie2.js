// HDMovie2 1.0.3 (2026-12) — hdmoviesluv.com, formerly hdmovie2.forum (DLE site; Bollywood, South Indian and
// Hindi-dubbed movies; listed in BeeTV under its old hdmovie2.sb domain).
// Search: DLE search page, matched by the TMDB id in the poster file name. Servers: the
// page's lazy player iframes (GXPlayer HLS; Abyss / OK.ru when present). Abyss/Hydrax links (short.ink, prvs.top mirrors, which no
// longer resolve as given) are opened on player.abyssplayer.com and decrypted to their
// direct MP4 renditions; OK.ru embeds are read from their signed metadata.
// --- Morrow: hedged fetch (shared snippet, keep identical across providers) ---
// The app runs ~50 providers at once, so extra connections congest the user's line.
// Only TMDB is hedged: a second attempt goes to api.tmdb.org if the first has not answered
// within 2.5 s; TMDB answers are cached per URL. Any other GET/HEAD is sent once, and retried
// once only when the connection failed outright within 1.5 s (refused/reset, not a timeout).
// Media, segment and link-check requests are never duplicated.
var fetch = (function (base) {
  if (typeof base !== "function" || base.__morrowHedged) return base;
  var HEDGE_MS = 2500;
  var TMDB_RE = /^https:\/\/api\.themoviedb\.org\//i;
  var tmdbCache = {};
  function once(url, options) {
    var t0 = Date.now();
    var p;
    try { p = Promise.resolve(base(url, options)); } catch (e) { p = Promise.reject(e); }
    return p.then(function (res) {
      var quickFail = res && !res.status && Date.now() - t0 < 1500 && !/time/i.test(String(res.statusText || ""));
      return quickFail ? Promise.resolve(base(url, options)).catch(function () { return res; }) : res;
    }, function (err) {
      if (Date.now() - t0 < 1500) return base(url, options);
      throw err;
    });
  }
  var hedged = function (url, options) {
    var method = String((options && options.method) || "GET").toUpperCase();
    if ((method !== "GET" && method !== "HEAD") || (options && (options.body || options.noHedge))) return base(url, options);
    var u = String(url);
    if (!(TMDB_RE.test(u) && method === "GET")) return once(url, options);
    var hit = tmdbCache[u];
    if (hit && Date.now() - hit.at < 30 * 60 * 1000) return Promise.resolve(typeof hit.res.clone === "function" ? hit.res.clone() : hit.res);
    options = Object.assign({}, options || {});
    options.timeoutMs = Math.min(Number(options.timeoutMs) || 6000, 6000);
    var alt = u.replace(TMDB_RE, "https://api.tmdb.org/");
    return new Promise(function (resolve, reject) {
      var started = 0, settled = 0, done = false, answer = null, lastErr = null, timer = null;
      function win(res) {
        done = true;
        clearTimeout(timer);
        // Stream-bodied responses can be read once: keep a clone for later readers.
        if (res.status === 200) tmdbCache[u] = { at: Date.now(), res: typeof res.clone === "function" ? res.clone() : res };
        resolve(res);
      }
      function start() {
        if (done || started >= 2) return;
        var target = started === 0 ? url : alt;
        started++;
        var p;
        try { p = Promise.resolve(base(target, options)); } catch (e) { p = Promise.reject(e); }
        p.then(function (res) { finish(res, null); }, function (err) { finish(null, err); });
      }
      function finish(res, err) {
        settled++;
        if (done) return;
        if (res && res.status >= 200 && res.status < 400) { win(res); return; }
        if (res && (!answer || (!answer.status && res.status))) answer = res;
        if (!res) lastErr = err;
        if (started < 2) {
          if (res && res.status) { win(res); return; }
          clearTimeout(timer); start(); return;
        }
        if (settled >= started) { done = true; if (answer) resolve(answer); else reject(lastErr); }
      }
      start();
      timer = setTimeout(start, HEDGE_MS);
    });
  };
  hedged.__morrowHedged = true;
  return hedged;
})(typeof globalThis !== "undefined" ? globalThis.fetch : undefined);
// --- end hedged fetch ---

const HDM_NAME = 'HDMovie2';
const HDM_SITES = ['https://hdmoviesluv.com'];
const HDM_REDIRECTOR = 'https://hdmovie2.gd/';
const HDM_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const HDM_TMDB_KEY = (typeof globalThis !== 'undefined' && typeof globalThis.TMDB_API_KEY === 'string' && globalThis.TMDB_API_KEY.trim()) || '439c478a771f35c05022f9feabcca01c';
const ABYSS_PLAYER = 'https://player.abyssplayer.com/';

async function hdmFetch(url, options, timeoutMs) {
  let timer;
  try {
    return await Promise.race([
      fetch(url, Object.assign({ timeoutMs: timeoutMs || 10000 }, options || {})),
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('timeout')), timeoutMs || 10000); })
    ]);
  } finally { if (timer !== undefined) clearTimeout(timer); }
}
function hdmHeaders(ref, extra) { return Object.assign({ 'User-Agent': HDM_UA, Accept: 'text/html,application/json,*/*;q=0.8', 'Accept-Language': 'en-US,en;q=0.9' }, ref ? { Referer: ref } : {}, extra || {}); }
function hdmNorm(s) { return String(s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/&amp;/g, '&').replace(/\band\b/g, '&').replace(/[^a-z0-9&]+/g, ''); }
function hdmEntities(s) { return String(s || '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n))); }
function hdmB64(s) { s = String(s).replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return atob(s); }

// --- Abyss / Hydrax direct MP4 (same scheme as animesalt.js) ---
function abyssCrypto() { try { return require('crypto-js'); } catch (_) { return globalThis.CryptoJS || null; } }
function abyssWordArray(C, bytes) { const words = []; for (let i = 0; i < bytes.length; i++) words[i >>> 2] |= bytes[i] << (24 - (i % 4) * 8); return C.lib.WordArray.create(words, bytes.length); }
function abyssWordBytes(wa) { const out = new Uint8Array(wa.sigBytes); for (let i = 0; i < wa.sigBytes; i++) out[i] = (wa.words[i >>> 2] >>> (24 - (i % 4) * 8)) & 255; return out; }
function abyssMd5(C, value) {
  // The player's md5 library hashes numbers as digit values, strings as UTF-8.
  if (typeof value === 'number') return C.MD5(abyssWordArray(C, String(value).split('').map(Number))).toString();
  return C.MD5(String(value)).toString();
}
function abyssCtr(C, keySource, bytes) {
  const keyHex = abyssMd5(C, keySource), keyBytes = Array.from(keyHex, ch => ch.charCodeAt(0));
  const counter = keyBytes.slice(0, 16), blocks = Math.ceil(bytes.length / 16), stream = [];
  for (let b = 0; b < blocks; b++) { stream.push(...counter); for (let i = 15; i >= 0; i--) { counter[i] = (counter[i] + 1) & 255; if (counter[i]) break; } }
  const key = abyssWordArray(C, keyBytes);
  const keystream = abyssWordBytes(C.AES.encrypt(abyssWordArray(C, stream), key, { mode: C.mode.ECB, padding: C.pad.NoPadding }).ciphertext);
  const out = new Uint8Array(bytes.length); for (let i = 0; i < bytes.length; i++) out[i] = bytes[i] ^ keystream[i]; return out;
}
function abyssLatin1(bytes) { let s = ''; for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + 8192))); return s; }
function abyssUtf8(bytes) { if (typeof TextDecoder !== 'undefined') return new TextDecoder().decode(bytes); return decodeURIComponent(escape(abyssLatin1(bytes))); }
function abyssBtoa(s) { return btoa(s).replace(/=+$/, ''); }
function abyssPlayerData(html) {
  const C = abyssCrypto(); if (!C) return null;
  const match = String(html).match(/(?:const|let|var)\s+datas\s*=\s*["']([A-Za-z0-9+/=_-]+)["']/); if (!match) return null;
  const data = JSON.parse(hdmB64(match[1]));
  if (typeof data.media === 'string') {
    const raw = Uint8Array.from(data.media, ch => ch.charCodeAt(0) & 255);
    data.media = JSON.parse(abyssUtf8(abyssCtr(C, data.user_id + ':' + data.slug + ':' + data.md5_id, raw)));
  }
  return data;
}
function abyssSoraUrl(C, data, source, host) {
  const path = '/mp4/' + data.md5_id + '/' + source.res_id + '/' + source.size + '?v=' + data.slug;
  return 'https://' + host + '/sora/' + source.size + '/' + abyssBtoa(abyssBtoa(abyssLatin1(abyssCtr(C, source.size, Array.from(new TextEncoder().encode(path))))));
}
async function abyssStreams(slug, target) {
  const page = await hdmFetch(ABYSS_PLAYER + '?v=' + encodeURIComponent(slug), { headers: hdmHeaders(target.site + '/') }, 10000);
  if (!page.ok) return [];
  const html = await page.text();
  const fileTitle = hdmEntities(((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '').trim());
  // The upload's file name carries the movie name; reject files for other titles.
  if (!target.names.some(n => n && hdmNorm(fileTitle).indexOf(n) === 0)) return [];
  const C = abyssCrypto(), data = abyssPlayerData(html), mp4 = data && data.media && data.media.mp4;
  if (!C || !mp4 || !Array.isArray(mp4.sources) || !Array.isArray(mp4.domains) || !data.md5_id || !data.slug) return [];
  const usable = mp4.sources.filter(s => s && Number(s.size) > 0 && s.res_id != null && s.label);
  const av1Sizes = usable.filter(s => String(s.codec).toLowerCase() === 'av1').map(s => Number(s.size));
  const h264 = usable.filter(s => String(s.codec || 'h264').toLowerCase() === 'h264' && !av1Sizes.includes(Number(s.size)));
  const pool = h264.length ? h264 : usable, byLabel = {};
  for (const s of pool) { const prev = byLabel[s.label]; if (!prev || (!!s.status > !!prev.status) || (!!s.status === !!prev.status && Number(s.size) > Number(prev.size))) byLabel[s.label] = s; }
  const height = label => parseInt(String(label).replace(/\D/g, ''), 10) || 0;
  const picks = Object.values(byLabel).sort((a, b) => height(b.label) - height(a.label)).slice(0, 3);
  const headers = { Referer: ABYSS_PLAYER, 'User-Agent': HDM_UA };
  const results = await Promise.all(picks.map(async source => {
    const host = mp4.domains.find(d => String(d).includes(source.sub)) || mp4.domains[Number(source.size) % mp4.domains.length]; if (!host) return null;
    const url = abyssSoraUrl(C, data, { size: Number(source.size), res_id: source.res_id }, host);
    // Busy hosts 302 to an edge that also checks the Referer; follow by hand without Origin.
    const rangeHeaders = Object.assign({}, headers, { Range: 'bytes=0-15' });
    let playable = false;
    for (let attempt = 0; attempt < 2 && !playable; attempt++) {
      try {
        let probe = await hdmFetch(url, { headers: rangeHeaders, redirect: 'manual' }, 8000);
        for (let hop = 0; hop < 3 && probe.status >= 300 && probe.status < 400; hop++) {
          const next = probe.headers.get('location'); if (!next) break;
          probe = await hdmFetch(new URL(next, url).href, { headers: rangeHeaders, redirect: 'manual' }, 8000);
        }
        playable = (probe.status === 206 || probe.status === 200) && /^video\//i.test(probe.headers.get('content-type') || '');
      } catch (_) {}
    }
    if (!playable) return null;
    const q = height(source.label);
    return { url, type: 'mp4', quality: q >= 1600 ? '2160p' : q ? q + 'p' : 'Auto', headers, host: 'Abyss', fileTitle };
  }));
  return results.filter(Boolean);
}

// --- OK.ru: signed metadata from the embed's data-options ---
async function okruStreams(embedUrl) {
  const id = (/videoembed\/(\d+)/.exec(embedUrl) || /video\/(\d+)/.exec(embedUrl) || [])[1];
  if (!id) return [];
  const r = await hdmFetch('https://ok.ru/videoembed/' + id, { headers: hdmHeaders('https://ok.ru/') }, 10000);
  if (!r.ok) return [];
  const opt = /data-options="([^"]+)"/.exec(await r.text());
  if (!opt) return [];
  const options = JSON.parse(hdmEntities(opt[1]));
  let meta = options.flashvars && options.flashvars.metadata;
  if (typeof meta === 'string') meta = JSON.parse(meta);
  if (!meta || !meta.movie || meta.movie.status !== 'OK') return [];
  const headers = { Referer: 'https://ok.ru/', 'User-Agent': HDM_UA };
  const out = [];
  if (meta.hlsManifestUrl) out.push({ url: meta.hlsManifestUrl, type: 'm3u8', quality: 'Auto', headers, host: 'OK.ru', fileTitle: meta.movie.title || '' });
  const names = { full: '1080p', hd: '720p', sd: '480p', low: '360p', lowest: '240p', mobile: '144p' };
  const videos = (meta.videos || []).filter(v => v && v.url && names[v.name]);
  if (videos.length) { const best = videos[videos.length - 1]; out.push({ url: best.url, type: 'mp4', quality: names[best.name], headers, host: 'OK.ru MP4', fileTitle: meta.movie.title || '' }); }
  return out;
}

// GXPlayer (watch.gxplayer.xyz/watch?v=ID): the page's `var video = {...}` -> /m3u8/{uid}/{md5}/master.txt
async function gxplayerStreams(embedUrl, target) {
  const r = await hdmFetch(embedUrl, { headers: hdmHeaders(target.site + '/') }, 8000);
  if (!r.ok) return [];
  const m = /var video\s*=\s*(\{[\s\S]*?\});/.exec(await r.text());
  if (!m) return [];
  const video = JSON.parse(m[1]);
  if (!video.uid || !video.md5 || String(video.status) !== '1') return [];
  const origin = (/^https?:\/\/[^/]+/.exec(r.url || embedUrl) || [])[0];
  let fileTitle = String(video.title || '');
  try { fileTitle = decodeURIComponent(fileTitle); } catch (_) {}
  let quality = '';
  try { const q = JSON.parse(video.quality || '[]'); quality = (Array.isArray(q) ? q : []).sort((a, b) => parseInt(b, 10) - parseInt(a, 10))[0] || ''; } catch (_) {}
  const headers = { Referer: r.url || embedUrl, Origin: origin, 'User-Agent': HDM_UA };
  return [{ url: origin + '/m3u8/' + video.uid + '/' + video.md5 + '/master.txt?s=1&id=' + video.id + '&cache=' + video.status, type: 'm3u8', quality, headers, host: 'GXPlayer', fileTitle }];
}

async function hdmResolve(embed, target) {
  const url = String(embed || '').trim().split(/\s+/)[0];
  if (!/^(?:https?:)?\/\//.test(url)) return [];
  const full = url.indexOf('//') === 0 ? 'https:' + url : url;
  const u = new URL(full);
  if (/gxplayer\./i.test(u.hostname)) return gxplayerStreams(full, target);
  // short.ink/<slug> (domain gone) and mirror/?v=<slug> links are Abyss uploads.
  let slug = null;
  if (/(?:^|\.)short\.ink$/i.test(u.hostname)) slug = u.pathname.replace(/^\/+|\/+$/g, '');
  // Abyss uploads are also fronted by rotating mirror domains (prvs.top, imagelovers.com, ...)
  // as <mirror>/?v=<slug>; the player page's own file name is checked afterwards.
  else if (u.searchParams.get('v') && (u.pathname === '/' || u.pathname === '')) slug = u.searchParams.get('v');
  if (slug && /^[A-Za-z0-9_-]{5,20}$/.test(slug)) return abyssStreams(slug, target);
  if (/(?:^|\.)ok\.ru$/i.test(u.hostname)) return okruStreams(full);
  return [];
}

// The site moved from DooPlay (hdmovie2.forum, now dead) to DataLife Engine (hdmoviesluv.com,
// reached from hdmovie2.gd -> hdmovie2.cards). DLE search: each result card's poster file is
// named <tmdbId>_poster_*.jpg, so the TMDB id is matched exactly; name + year is the fallback.
async function hdmSearch(site, target) {
  let html = '';
  for (const q of target.queries) {
    const r = await hdmFetch(site + '/index.php?do=search&subaction=search&story=' + encodeURIComponent(q), { headers: hdmHeaders(site + '/') }, 8000);
    if (!r.ok) continue;
    html = await r.text();
    if (/<article[^>]*class="item movies"/.test(html)) break;
  }
  const hits = [];
  for (const m of html.matchAll(/<article[^>]*class="item movies"[\s\S]*?<\/article>/g)) {
    const card = m[0];
    const link = /<h3><a href="([^"]+)">([\s\S]*?)<\/a><\/h3>/.exec(card);
    if (!link) continue;
    hits.push({
      url: link[1], title: hdmEntities(link[2].trim()),
      tmdb: (/\/(\d+)_poster_/.exec(card) || [])[1] || '',
      year: Number((/<span>\s*(\d{4})\s*<\/span>/.exec(card) || [])[1] || 0)
    });
  }
  const exact = hits.find(h => h.tmdb && h.tmdb === target.tmdbId);
  if (exact) return exact;
  for (const h of hits) {
    if (h.tmdb) continue; // a card with another TMDB id is a different title
    if (!target.names.includes(hdmNorm(h.title.replace(/\s*\(\d{4}\).*$/, '')))) continue;
    if (target.year && h.year && Math.abs(h.year - target.year) > 1) continue;
    return h;
  }
  return null;
}

// Current domain: the fixed list first, then wherever the hdmovie2.* redirect chain lands.
async function hdmSites() {
  const sites = HDM_SITES.slice();
  try {
    const r = await hdmFetch(HDM_REDIRECTOR, { headers: hdmHeaders('') }, 6000);
    const origin = (/^https?:\/\/[^/]+/.exec(r.url || '') || [])[0];
    if (origin && sites.indexOf(origin) < 0 && !/hdmovie2\.(gd|cards)$/i.test(origin)) sites.push(origin);
  } catch (_) {}
  return sites;
}

async function getStreams(tmdbId, mediaType) {
  const id = String(tmdbId || '').replace(/^tmdb:/, '');
  if (mediaType !== 'movie' || !/^\d+$/.test(id)) return [];
  try {
    const dr = await hdmFetch('https://api.themoviedb.org/3/movie/' + id + '?api_key=' + HDM_TMDB_KEY, { headers: { Accept: 'application/json' } }, 8000);
    if (!dr.ok) return [];
    const detail = await dr.json();
    if (!detail.title) return [];
    const names = [detail.title, detail.original_title].filter(Boolean);
    const target = {
      tmdbId: id, query: detail.title, queries: names.concat(names.map(n => n.split(/\s+-\s+|:\s+/)[0])).filter((v, i, a) => v && a.indexOf(v) === i),
      names: names.map(hdmNorm).filter(Boolean), year: Number(String(detail.release_date || '').slice(0, 4)) || 0
    };
    let sites = HDM_SITES.slice();
    for (let i = 0; i < sites.length; i++) {
      const site = sites[i];
      target.site = site;
      let hit = null;
      try { hit = await hdmSearch(site, target); } catch (_) {}
      if (!hit) {
        // The fixed domain failed: look up the current one once.
        if (i === sites.length - 1 && sites.length === HDM_SITES.length) sites = await hdmSites();
        continue;
      }
      const pr = await hdmFetch(hit.url, { headers: hdmHeaders(site + '/') }, 8000);
      if (!pr.ok) continue;
      const page = await pr.text();
      // Player tabs are lazy iframes (data-src); the "Super Player" tab is the allmovieland
      // player, which has its own provider.
      const embeds = [];
      for (const m of page.matchAll(/<iframe[^>]+(?:data-src|src)="([^"]+)"/g)) {
        const u = hdmEntities(m[1]);
        if (/^(?:https?:)?\/\//.test(u) && embeds.indexOf(u) < 0) embeds.push(u);
      }
      const resolved = await Promise.all(embeds.slice(0, 6).map(e => hdmResolve(e, target).catch(() => [])));
      const h1 = ((/<h1[^>]*>([\s\S]*?)<\/h1>/.exec(page) || [])[1] || '').trim();
      const hindi = /hindi/i.test(hit.title + ' ' + h1);
      const out = [];
      for (const s of resolved.flat()) {
        if (out.some(x => x.url === s.url)) continue;
        // A post can mix uploads (e.g. a Tamil original next to the Hindi dub); the file name wins.
        const ft = String(s.fileTitle || '');
        const lang = /hindi/i.test(ft) ? 'hi' : /tamil/i.test(ft) ? 'ta' : /telugu/i.test(ft) ? 'te' : /malayalam/i.test(ft) ? 'ml' : /kannada/i.test(ft) ? 'kn' : hindi ? 'hi' : 'und';
        const langName = { hi: ' · Hindi', ta: ' · Tamil', te: ' · Telugu', ml: ' · Malayalam', kn: ' · Kannada' }[lang] || '';
        out.push({
          name: HDM_NAME + ' · ' + s.host + langName + (s.quality === '2160p' ? ' [4K]' : ''),
          title: ft || hdmEntities(h1) || hit.title,
          url: s.url, type: s.type, quality: s.quality, language: lang, provider: HDM_NAME, headers: s.headers, subtitles: []
        });
      }
      if (out.length) return out;
    }
  } catch (_) {}
  return [];
}

module.exports = { getStreams };

// --- Morrow: quality labels (shared snippet, keep identical across providers) ---
// Every stream gets a real quality: HLS streams without one are read from the master playlist's
// highest RESOLUTION (width counts too: 1920x800 is 1080p), files from their name. A server that
// (same name and language) keeps its 480p/360p copies after its better ones; the list is sorted best quality first.
// At most 3 master playlists are read per request, and none when the provider answered within 2.5 s
// (a fast first answer matters more than a label; those streams stay "Auto").
(function () {
  var RANK = { "2160p": 6, "1440p": 5, "1080p": 4, "720p": 3, "480p": 2, "360p": 1 };
  function fromSize(w, h) {
    if (w >= 3200 || h >= 1600) return "2160p";
    if (w >= 2300 || h >= 1300) return "1440p";
    if (w >= 1700 || h >= 950) return "1080p";
    if (w >= 1100 || h >= 650) return "720p";
    if (w >= 760 || h >= 440) return "480p";
    return w || h ? "360p" : "";
  }
  function fromText(text) {
    var s = String(text || "");
    if (/2160p|\b4k\b|\buhd\b/i.test(s)) return "2160p";
    var m = s.match(/\b(1440|1080|720|576|480|360|240)p?\b/i);
    if (m) return m[1] === "576" ? "480p" : m[1] === "240" ? "360p" : m[1] + "p";
    m = s.match(/\b(\d{3,4})x(\d{3,4})\b/);
    return m ? fromSize(Number(m[1]), Number(m[2])) : "";
  }
  function known(q) { return !!RANK[String(q || "").toLowerCase()]; }
  function norm(q) {
    var s = String(q || "").toLowerCase();
    if (RANK[s]) return s;
    var t = fromText(s);
    return t || "";
  }
  function isHls(st) { return /\.m3u8(\?|$)|\/hls|m3u8/i.test(String(st.url || "")) || /m3u8|hls/i.test(String(st.type || "")); }
  function readMaster(st, ms) {
    var timer;
    var f = typeof fetch === "function" ? fetch : (typeof globalThis !== "undefined" ? globalThis.fetch : null);
    if (!f) return Promise.resolve("");
    var req = Promise.resolve(f(st.url, { headers: st.headers || {}, timeoutMs: Math.max(1000, ms) })).then(function (res) {
      return res && res.ok ? res.text() : "";
    }).then(function (text) {
      var best = 0, label = "";
      String(text || "").replace(/RESOLUTION=(\d+)x(\d+)/g, function (_, w, h) {
        var q = fromSize(Number(w), Number(h));
        if ((RANK[q] || 0) > best) { best = RANK[q]; label = q; }
        return _;
      });
      return label;
    }).catch(function () { return ""; });
    return Promise.race([req, new Promise(function (resolve) { timer = setTimeout(function () { resolve(""); }, ms); })])
      .then(function (v) { clearTimeout(timer); return v; });
  }
  function serverKey(st) {
    return String(st.language || "").toLowerCase() + "|" + String(st.name || "").replace(/\b(2160|1440|1080|720|576|480|360|240)p\b|\b4k\b|\bauto\b|\bhd\b|\bsd\b/gi, "").replace(/[\s·|\-\[\]()]+/g, " ").trim().toLowerCase();
  }
  function fix(list, started) {
    if (!Array.isArray(list) || !list.length) return list;
    var spent = Date.now() - started;
    var budget = spent > 3500 ? 500 : 1000;
    var jobs = [];
    var probes = 0;
    list.forEach(function (st) {
      if (!st || typeof st !== "object") return;
      var q = norm(st.quality);
      if (!q) q = fromText(st.name) || fromText(st.title) || fromText(st.url);
      if (q) { st.quality = q; return; }
      if (isHls(st) && probes < 3 && spent > 2500) {
        probes++;
        jobs.push(readMaster(st, budget).then(function (label) { st.quality = label || "Auto"; }));
      } else {
        st.quality = "Auto";
      }
    });
    return Promise.all(jobs).then(function () {
      var bestBy = {};
      list.forEach(function (st) {
        if (!st || typeof st !== "object") return;
        var k = serverKey(st);
        bestBy[k] = Math.max(bestBy[k] || 0, RANK[st.quality] || 0);
      });
      // Lower-quality copies are kept (listed after the better ones): they are fallbacks that play.
      var kept = list.slice();
      // Best quality first ("Auto" = adaptive, ranked with 1080p); ties keep the provider's order.
      return kept.map(function (st, i) { return { st: st, i: i }; }).sort(function (a, b) {
        var ra = a.st && a.st.quality === "Auto" ? 3.5 : (RANK[a.st && a.st.quality] || 0);
        var rb = b.st && b.st.quality === "Auto" ? 3.5 : (RANK[b.st && b.st.quality] || 0);
        return (rb - ra) || (a.i - b.i);
      }).map(function (x) { return x.st; });
    });
  }
  function wrap(fn) {
    if (typeof fn !== "function" || fn.__morrowQuality) return fn;
    var wrapped = function () {
      var started = Date.now();
      return Promise.resolve(fn.apply(this, arguments)).then(function (list) { return fix(list, started); }).catch(function () { return []; });
    };
    wrapped.__morrowQuality = true;
    return wrapped;
  }
  if (typeof module !== "undefined" && module.exports && typeof module.exports.getStreams === "function") {
    module.exports.getStreams = wrap(module.exports.getStreams);
  }
  var g = typeof globalThis !== "undefined" ? globalThis : typeof global !== "undefined" ? global : null;
  if (g && typeof g.getStreams === "function") g.getStreams = wrap(g.getStreams);
})();
// --- end quality labels ---

// --- Morrow: Hindi audio label (shared snippet, keep identical across providers) ---
// Puts "(Hindi)" at the front of every stream whose name/title/language says it carries
// Hindi audio, so viewers can spot Hindi links without trying each one.
(function () {
  var HINDI_RE = /\bhindi\b|\bhin\b|\[\s*hi\s*\]|\(\s*hi\s*\)|🇮🇳|हिन्दी|हिंदी/i;
  function isHindi(stream) {
    if (!stream || typeof stream !== "object") return false;
    var lang = String(stream.language || "").toLowerCase();
    if (lang === "hi" || lang === "hin" || lang.indexOf("hindi") !== -1) return true;
    return HINDI_RE.test(String(stream.name || "") + " " + String(stream.title || "") + " " + String(stream.description || ""));
  }
  function tag(list) {
    if (!Array.isArray(list)) return list;
    list.forEach(function (stream) {
      if (!isHindi(stream)) return;
      var name = String(stream.name || "");
      if (/^[​‌‍﻿]*\(Hindi\)/.test(name)) return;
      // Keep any leading zero-width sort tag in front.
      stream.name = name.replace(/^([​‌‍﻿]*)/, "$1(Hindi) ");
      if (!stream.language) stream.language = "hi";
    });
    return list;
  }
  function wrap(fn) {
    if (typeof fn !== "function" || fn.__morrowHindi) return fn;
    var wrapped = function () {
      return Promise.resolve(fn.apply(this, arguments)).then(tag);
    };
    wrapped.__morrowHindi = true;
    return wrapped;
  }
  if (typeof module !== "undefined" && module.exports && typeof module.exports.getStreams === "function") {
    module.exports.getStreams = wrap(module.exports.getStreams);
  }
  var g = typeof globalThis !== "undefined" ? globalThis : typeof global !== "undefined" ? global : null;
  if (g && typeof g.getStreams === "function") g.getStreams = wrap(g.getStreams);
})();

// --- Morrow: play check (shared snippet, keep identical across providers) ---
// Runs last on every stream list:
// 1. Play check (when MORROW_NET_CHECK is true for this provider): open each stream the way the
//    player does, with its own headers: HLS = playlist -> first variant -> first segment; files =
//    128 KB read 1 MB into the file. Dropped: HTTP errors, unreachable hosts, HTML/JSON error
//    pages, image-wrapped segments, ZIP archives, Drive mirrors over quota. Hosts reading under
//    0.2 MB/s stay, listed last. Checks run in parallel and never hold the answer more than
//    1.5 s: a link still being checked then is kept as "unknown", after the checked ones (a
//    Worker file mirror only if nothing checked out).
// 2. Status for the app: behaviorHints.morrowCheck = "ok" (media bytes read), "responds" (the URL
//    answered, media not confirmed) or "unknown" (not checked); behaviorHints.seekable = false
//    when the host ignores byte ranges.
// 3. Seek order: per file, range-capable links first, no-seek links (seekable=false) last, and a
//    no-seek link dropped when a seekable link to the same file answered.
// 4. Clean names (no emoji / "Working" / "Unverified" text, no zero-width sort tags) and a
//    clear Hindi label: "(Hindi) " in front and language "hi" for every stream with Hindi audio
//    (name/title/language, or a Hindi AUDIO rendition in the HLS master when it was read), and
//    for DUAL/MULTI-audio files of a Hindi-original title (TMDB original_language "hi").
var MORROW_NET_CHECK = false; // per provider: network play check on (true) or status/labels only (false)
(function () {
  if (typeof module === "undefined" || !module.exports || typeof module.exports.getStreams !== "function") return;
  var NET = typeof MORROW_NET_CHECK !== "undefined" && MORROW_NET_CHECK === true;
  var HINDI_RE = /\bhindi\b|\bhin\b|\[\s*hi\s*\]|\(\s*hi\s*\)|हिन्दी|हिंदी/i;
  // Hosts that ignore byte ranges (a Range GET answers 200): the player can't seek or resume.
  var NO_RANGE_RE = /^https:\/\/(video-downloads\.googleusercontent\.com|busycdn\.instadl\.rest)\/|^https:\/\/sun1\.warmsquare\.top\/(?![^?#]*m3u8)/i;
  var CHECK_MS = 1500, SLOW_BPS = 200000, SAMPLE = 131072;
  var inner = module.exports.getStreams;
  function hdrs(stream, extra) {
    var h = {}, src = (stream && stream.headers) || {};
    Object.keys(src).forEach(function (k) { if (src[k] != null && String(src[k]) !== "") h[k] = String(src[k]); });
    if (!Object.keys(h).some(function (k) { return k.toLowerCase() === "user-agent"; })) h["User-Agent"] = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
    return Object.assign(h, extra || {});
  }
  function get(url, headers, ms) { return fetch(url, { headers: headers, timeoutMs: Math.max(800, ms) }); }
  function bytes(res, max) {
    var len = Number(res.headers && res.headers.get && res.headers.get("content-length")) || 0;
    if (res.status === 200 && len > 4 * max) return Promise.resolve(null); // range ignored: don't pull the whole file
    if (typeof res.arrayBuffer === "function") return res.arrayBuffer().then(function (b) { return new Uint8Array(b); });
    return res.text().then(function (t) { var a = new Uint8Array(Math.min(t.length, max)); for (var i = 0; i < a.length; i++) a[i] = t.charCodeAt(i) & 255; return a; });
  }
  // HTTP errors are final; status 0 = no answer: a timeout is "unknown", a refused/unresolvable host is dead.
  function failed(res) {
    if (!res || !res.status) return /timed? ?out/i.test(String(res && res.statusText || "timeout")) ? { state: "unknown" } : { state: "dead" };
    return res.status >= 400 ? { state: "dead" } : null;
  }
  function head(a, n) { var s = ""; for (var i = 0; i < Math.min(n, a.length); i++) s += String.fromCharCode(a[i]); return s; }
  // "bad" = not media a player can read; "" = looks fine (or encrypted, which can't be judged).
  function badBytes(a, ct) {
    if (!a || !a.length) return "empty";
    var s = head(a, 64), t = s.replace(/^[\s﻿]+/, "").toLowerCase();
    if (/^<(!doctype|html|head|body|\?xml(?![\s\S]*mpd))/.test(t) || /^\{\s*"/.test(t) || /^error code/.test(t)) return "html/json";
    if (/^\x89png|^gif8|^\xff\xd8\xff|^bm/.test(s.toLowerCase()) || /^riff....webp/.test(s.toLowerCase())) return "image";
    if (/^pk\x03\x04/.test(s.toLowerCase()) || /zip|x-rar/.test(ct)) return "archive";
    return "";
  }
  function firstUri(text, base) {
    var lines = text.split(/\r?\n/).map(function (l) { return l.trim(); }), variant = false;
    for (var i = 0; i < lines.length; i++) {
      if (/^#EXT-X-STREAM-INF/.test(lines[i])) variant = true;
      else if (lines[i] && lines[i].charAt(0) !== "#") return { uri: new URL(lines[i], base).toString(), variant: variant };
    }
    return null;
  }
  // -> {state: "ok"|"dead"|"unknown", bps}
  async function check(stream, ms) {
    var t0 = Date.now(), left = function () { return ms - (Date.now() - t0); };
    var url = String(stream.url || "");
    var isHls = /m3u8|hls/i.test(String(stream.type || "")) || /\.m3u8|\/hls|\/playlist|master\.txt|\.txt(\?|$)|m3u8/i.test(url);
    var isDash = /mpd|dash/i.test(String(stream.type || "")) || /\.mpd(\?|$)/i.test(url);
    if (isDash) return { state: "unknown" };
    // Google's generated files ignore byte ranges (a check would pull the whole file); their providers check them.
    if (NO_RANGE_RE.test(url)) return { state: "skip" };
    if (!isHls) {
      // Files: a ranged read 1 MB in (Drive-backed mirrors over quota refuse it; tiny ranges pass).
      var res = await get(url, hdrs(stream, { Range: "bytes=1048576-" + (1048576 + SAMPLE - 1) }), left());
      if (res.status === 416) res = await get(url, hdrs(stream, { Range: "bytes=0-" + (SAMPLE - 1) }), left());
      if (failed(res)) return failed(res);
      var ct = String(res.headers.get("content-type") || "").toLowerCase();
      if (/text\/html|json/.test(ct)) return { state: "dead" };
      var t1 = Date.now(), body = await bytes(res, SAMPLE);
      if (!body) return { state: "responds", seekable: false };
      if (/^#EXTM3U/.test(head(body, 16).replace(/^[\s﻿]+/, ""))) isHls = true;
      else {
        if (res.status === 206 ? /html\/json|archive/.test(badBytes(body, ct)) : badBytes(body, ct)) return { state: "dead" };
        return { state: "ok", seekable: res.status === 206, bps: body.length / Math.max(0.05, (Date.now() - t0 - Math.min(t1 - t0, 300)) / 1000) };
      }
    }
    var cur = url, text = "", base = url, hindi = false;
    for (var hop = 0; hop < 3; hop++) {
      var r = await get(cur, hdrs(stream), left());
      if (failed(r)) return failed(r);
      base = r.url || cur;
      if ((Number(r.headers.get("content-length")) || 0) > 4 * SAMPLE) return { state: "responds" }; // a file, not a playlist
      text = String(await r.text()).replace(/^[\s﻿]+/, "");
      if (!/^#EXTM3U/.test(text)) return { state: "dead" };
      if (/#EXT-X-MEDIA:[^\n]*TYPE=AUDIO[^\n]*(LANGUAGE="(hi|hin|hindi)[^"]*"|NAME="[^"]*hindi)/i.test(text)) hindi = true;
      var next = firstUri(text, base);
      if (!next) return { state: "dead" };
      if (!next.variant) break;
      cur = next.uri;
    }
    var seg = firstUri(text, base);
    if (!seg || seg.variant) return { state: "responds", hindi: hindi };
    var mapUri = (text.match(/#EXT-X-MAP:[^\n]*URI="([^"]+)"/) || [])[1];
    var encrypted = /#EXT-X-KEY:METHOD=(AES|SAMPLE)/.test(text);
    var s0 = Date.now();
    var sr = await get(seg.uri, hdrs(stream, { Range: "bytes=0-" + (SAMPLE - 1) }), left());
    if (failed(sr)) return failed(sr);
    var sct = String(sr.headers.get("content-type") || "").toLowerCase();
    var s1 = Date.now(), sb = await bytes(sr, SAMPLE);
    if (!sb) return { state: "responds", hindi: hindi };
    var bad = badBytes(sb, sct);
    if (bad && !(encrypted && bad !== "empty" && !/html\/json/.test(bad))) return { state: "dead" };
    if (encrypted && bad) return { state: "responds", hindi: hindi };
    if (mapUri) { try { var mr = await get(new URL(mapUri, base).toString(), hdrs(stream), left()); if (failed(mr)) return failed(mr); } catch (e) {} }
    return { state: "ok", hindi: hindi, bps: sb.length / Math.max(0.05, (Date.now() - s0 - Math.min(s1 - s0, 300)) / 1000) };
  }

  // Check marks the providers used to put in names/titles ("✅ Working", "⚠️ Unverified", ...).
  // Emoji/pictographs (incl. flags) are removed from names and titles; plain text stays.
  var EMOJI_RE = /(?:[\u2190-\u21ff\u2300-\u23ff\u2460-\u24ff\u25a0-\u27bf\u2900-\u297f\u2b00-\u2bff\u3297\u3299]|\ud83c[\udc00-\udfff]|\ud83d[\udc00-\udfff]|\ud83e[\udc00-\udfff])[\ufe0e\ufe0f]?/g;
  function clean(text) {
    return String(text || "").replace(/[\u200b\u200c\u200d\ufeff]/g, "")
      .replace(/(\s*\|)?\s*(\u2705|\u2611\ufe0f?|\u2714\ufe0f?|\u26a0\ufe0f?)\s*(working|checked|verified|unverified|unchecked)?/gi, function (m, pipe) { return pipe ? "" : " "; })
      .replace(EMOJI_RE, " ").replace(/[\ufe0e\ufe0f]/g, "")
      .replace(/^[ \t]+/gm, "").replace(/[ \t]{2,}/g, " ").replace(/(\|[ \t]*){2,}/g, "| ").replace(/^[ \t]*[|\u2022\u00b7][ \t]*/gm, "")
      .replace(/[ \t]+$/gm, "").replace(/[ \t]*[|\u2022\u00b7]$/gm, "").replace(/[ \t]+$/gm, "").trim();
  }
  // Status when no network check ran here: a provider check mark means the URL answered.
  function hintState(s) {
    var t = String(s.name || "") + " " + String(s.title || "");
    if (/\u2705|\bworking\b|\bchecked\b/i.test(t) && !/unverified|unchecked/i.test(t)) return "responds";
    return "unknown";
  }
  function finish(s, v) {
    var bh = s.behaviorHints = Object.assign({}, s.behaviorHints || {});
    if (!bh.morrowCheck) {
      if (!v) bh.morrowCheck = hintState(s);
      else if (v.state === "ok") bh.morrowCheck = "ok";
      else if (v.state === "responds") bh.morrowCheck = "responds";
      else if (v.state === "skip") bh.morrowCheck = hintState(s) === "responds" ? "responds" : "unknown";
      else bh.morrowCheck = "unknown";
    }
    if (NO_RANGE_RE.test(String(s.url || "")) || (v && v.seekable === false)) bh.seekable = false;
    if (v && v.bps) bh.morrowSpeedMBps = Math.round(v.bps / 1e4) / 100;
    var rawText = String(s.name || "") + " " + String(s.title || "") + " " + String(s.description || "");
    s.name = clean(s.name);
    if (typeof s.title === "string") s.title = clean(s.title);
    if (typeof s.description === "string") s.description = clean(s.description);
    var lang = String(s.language || "").toLowerCase();
    var hindi = (v && v.hindi) || lang === "hi" || lang === "hin" || lang.indexOf("hindi") !== -1 ||
      HINDI_RE.test(rawText) || /\ud83c\uddee\ud83c\uddf3/.test(rawText);
    if (hindi) {
      if (!/^\(Hindi\)/.test(s.name)) s.name = ("(Hindi) " + s.name.replace(/\s*\(Hindi\)\s*/, " ")).trim();
      s.language = "hi";
    }
    return s;
  }
  // Hindi-original titles: their DUAL/MULTI-audio files carry Hindi even when the name doesn't say it.
  // One small TMDB request per provider call, started in parallel with the provider and cached.
  var ORIG_LANG = {};
  function originalLanguage(args) {
    var id = String(args[0] || "").replace(/^tmdb:/, ""), kind = args[1] === "movie" ? "movie" : "tv";
    if (!/^\d+$/.test(id) || !(args[1] === "movie" || args[1] === "tv" || args[1] === "series")) return Promise.resolve("");
    var key = kind + ":" + id;
    if (!ORIG_LANG[key]) {
      var apiKey = (typeof globalThis !== "undefined" && typeof globalThis.TMDB_API_KEY === "string" && globalThis.TMDB_API_KEY) || "439c478a771f35c05022f9feabcca01c";
      var timer;
      ORIG_LANG[key] = Promise.race([
        Promise.resolve(fetch("https://api.themoviedb.org/3/" + kind + "/" + id + "?api_key=" + apiKey, { timeoutMs: 2500 }))
          .then(function (r) { return r && r.ok ? r.json() : null; }).then(function (j) { return (j && j.original_language) || ""; }).catch(function () { return ""; }),
        new Promise(function (resolve) { timer = setTimeout(function () { resolve(""); }, 2500); })
      ]).then(function (v) { clearTimeout(timer); if (!v) delete ORIG_LANG[key]; return v; });
    }
    return ORIG_LANG[key];
  }
  async function tagHindiOriginal(list, args) {
    var dual = list.filter(function (s) {
      return s && typeof s === "object" && s.language !== "hi" &&
        /\bdual\b|\bmulti\b|dual[-_. ]?audio|multi[-_. ]?audio/i.test(String(s.name || "") + " " + String(s.title || "") + " " + String(s.url || ""));
    });
    if (!dual.length) return list;
    if ((await originalLanguage(args)) !== "hi") return list;
    dual.forEach(function (s) { s.language = "hi"; if (!/^\(Hindi\)/.test(String(s.name || ""))) s.name = ("(Hindi) " + String(s.name || "")).trim(); });
    return list;
  }

  // Seeking: per file, links that honour byte ranges come first (direct/R2/FSL/Pixeldrain, then
  // Worker mirrors), links that ignore ranges (Google "10Gbps" etc., seekable=false) last. A
  // no-seek link is dropped when a seekable link to the same file (same size or file name) answered.
  function fileKey(s) {
    var text = String(s.size || "") + " " + String(s.title || "") + " " + String(s.name || "");
    var m = text.match(/(\d+(?:\.\d+)?)\s*(GB|MB)\b/i);
    if (m) return "size:" + Number(m[1]).toFixed(1) + m[2].toUpperCase();
    var f = String(s.url || "").split(/[?#]/)[0].split("/").pop();
    try { f = decodeURIComponent(f); } catch (e) {}
    return /\.(mkv|mp4|avi|webm)$/i.test(f) ? "file:" + f.toLowerCase() : "";
  }
  function seekTier(s) {
    var bh = s.behaviorHints || {}, url = String(s.url || "");
    if (bh.seekable === false || NO_RANGE_RE.test(url)) return 3;
    if (bh.morrowSlow || /^https?:\/\/[^\/?#]+\.workers\.dev\//i.test(url)) return 2;
    return 1;
  }
  function seekOrder(list) {
    var seekableFiles = {};
    list.forEach(function (s) {
      if (!s || typeof s !== "object") return;
      var bh = s.behaviorHints || {}, k = fileKey(s);
      if (k && seekTier(s) < 3 && (bh.morrowCheck === "ok" || bh.morrowCheck === "responds")) seekableFiles[k] = true;
    });
    var kept = list.filter(function (s) {
      if (!s || typeof s !== "object") return true;
      var k = fileKey(s);
      return !(seekTier(s) === 3 && k && seekableFiles[k]);
    });
    return kept.map(function (s, i) { return { s: s, t: s && typeof s === "object" ? seekTier(s) : 1, i: i }; })
      .sort(function (a, b) { return (a.t - b.t) || (a.i - b.i); }).map(function (o) { return o.s; });
  }
  module.exports.getStreams = async function () {
    var args = Array.prototype.slice.call(arguments);
    // Started alongside the provider (not after it), so a fast answer never waits on TMDB.
    originalLanguage(args).catch(function () { return ""; });
    var list = await inner.apply(this, arguments);
    if (!Array.isArray(list) || !list.length) return Array.isArray(list) ? list : [];
    if (!NET) return seekOrder(await tagHindiOriginal(list.map(function (s) { return s && typeof s === "object" ? finish(s, null) : s; }), args));
    var ms = CHECK_MS;
    var verdicts = await Promise.all(list.map(function (s) {
      if (!s || !s.url || s.noPlayCheck) return Promise.resolve({ state: "skip" });
      var timer;
      return Promise.race([
        check(s, ms).catch(function () { return { state: "unknown" }; }),
        new Promise(function (resolve) { timer = setTimeout(function () { resolve({ state: "unknown" }); }, ms); })
      ]).then(function (v) { clearTimeout(timer); return v; });
    }));
    var out = [], anyOk = verdicts.some(function (v) { return v.state === "ok"; });
    list.forEach(function (s, i) {
      var v = verdicts[i];
      if (!s || v.state === "dead") return;
      // Unchecked Drive-index Worker mirrors ("/<hash>::<hash>/") are mostly over quota: keep them only if nothing checked out.
      if (v.state === "unknown" && anyOk && /^https?:\/\/[^\/?#]+\.workers\.dev\/[0-9a-f]{20,}::/i.test(String(s.url))) return;
      if (s.noPlayCheck) delete s.noPlayCheck;
      var slow = v.state === "ok" && v.bps > 0 && v.bps < SLOW_BPS;
      finish(s, v);
      if (slow) {
        s.behaviorHints.morrowSlow = true;
        s.title = String(s.title || "") + (s.title ? "\n" : "") + "Slow host (" + (v.bps / 1e6).toFixed(2) + " MB/s)";
      }
      out.push({ s: s, rank: v.state === "ok" ? (slow ? 2 : 0) : v.state === "unknown" ? 1 : 0.5, i: i });
    });
    out.sort(function (a, b) { return (a.rank - b.rank) || (a.i - b.i); });
    return seekOrder(await tagHindiOriginal(out.map(function (o) { return o.s; }), args));
  };
})();
// --- end play check ---
