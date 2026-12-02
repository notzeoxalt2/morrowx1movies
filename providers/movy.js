// Movy 1.0.0 (2026-12) — movy.sx, whose player backend is Vidy (www.vidy.st) / api.wecollege.net.
// Flow (ported from the vidy.st player bundle):
//   1. GET  api.wecollege.net/seed?mediaId=<tmdbId>           -> { seed, ttlMs }  (one seed per lookup;
//      the endpoint is rate limited, so it is fetched once and shared by every server)
//   2. GET  api.wecollege.net/<server>/sources?title=..&enc=2&seed=<seed>  -> base64url ciphertext
//   3. XOR with a keystream derived from (seed, tmdbId); plaintext = "mvm1" + JSON {sources, subtitles}.
// Each server is a city name (Miami, Boise, ... ). Media hosts mostly need the vidy.st Referer/Origin;
// a few (vimeos) refuse it, so every link is checked with and without it and only working, full-length
// links are returned.
// --- Morrow: hedged fetch (shared snippet, keep identical across providers) ---
// Some connections never get through (seen: a TCP connect hangs 7-20 s while a new attempt
// connects in 0.2 s). For GET/HEAD requests, open a second connection if the first has not
// answered within 1 s (or failed outright) and use the first good (2xx/3xx) answer.
// TMDB: 4 s per attempt, the second attempt goes to api.tmdb.org, answers are cached per URL.
var fetch = (function (base) {
  if (typeof base !== "function" || base.__morrowHedged) return base;
  var HEDGE_MS = 1000;
  var TMDB_RE = /^https:\/\/api\.themoviedb\.org\//i;
  var tmdbCache = {};
  var hedged = function (url, options) {
    var method = String((options && options.method) || "GET").toUpperCase();
    if ((method !== "GET" && method !== "HEAD") || (options && (options.body || options.noHedge))) return base(url, options);
    var u = String(url);
    var isTmdb = TMDB_RE.test(u) && method === "GET";
    var alt = u;
    if (isTmdb) {
      var hit = tmdbCache[u];
      if (hit && Date.now() - hit.at < 30 * 60 * 1000) return Promise.resolve(typeof hit.res.clone === "function" ? hit.res.clone() : hit.res);
      options = Object.assign({}, options || {});
      options.timeoutMs = Math.min(Number(options.timeoutMs) || 4000, 4000);
      alt = u.replace(TMDB_RE, "https://api.tmdb.org/");
    }
    return new Promise(function (resolve, reject) {
      var started = 0, settled = 0, done = false, answer = null, lastErr = null, timer = null;
      function win(res) {
        done = true;
        clearTimeout(timer);
        // Stream-bodied responses can be read once: keep a clone for later readers.
        if (isTmdb && res.status === 200) tmdbCache[u] = { at: Date.now(), res: typeof res.clone === "function" ? res.clone() : res };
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
        // Keep an HTTP answer (4xx/5xx) over a failed connection (status 0 / error).
        if (res && (!answer || (!answer.status && res.status))) answer = res;
        if (!res) lastErr = err;
        if (started < 2) {
          // A definite HTTP answer is final; only a failed connection is retried at once.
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

const MOVY_API = 'https://api.wecollege.net';
const MOVY_SITE = 'https://www.vidy.st';
const MOVY_HEADERS = { Referer: MOVY_SITE + '/', Origin: MOVY_SITE };
const MOVY_TMDB_KEY = '439c478a771f35c05022f9feabcca01c';
const MOVY_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

// name, API path, audio language, optional quality filter (the API mixes languages on some servers).
const MOVY_SERVERS = [
    { name: 'Miami', path: 'miami', lang: 'en' },
    { name: 'Boise', path: 'boise', lang: 'en' },
    { name: 'Nashville', path: 'nashville', lang: 'en', altTitle: true },
    { name: 'Chicago', path: 'chicago', lang: 'en', altTitle: true },
    { name: 'Vegas', path: 'vegas', lang: 'en' },
    { name: 'Reno', path: 'reno', lang: 'en' },
    { name: 'Oakland', path: 'oakland', lang: 'en' },
    { name: 'Seattle', path: 'seattle', lang: 'en' },
    { name: 'Phoenix', path: 'phoenix', lang: 'en' },
    { name: 'Atlanta', path: 'atlanta', lang: 'en' },
    { name: 'Portland', path: 'portland', lang: 'en' },
    { name: 'Austin', path: 'austin', lang: 'en', onlyQuality: 'English' },
    { name: 'Munich', path: 'munich', lang: 'de', extra: { language: 'german' } },
    { name: 'Berlin', path: 'berlin', lang: 'de' },
    { name: 'Paris', path: 'paris', lang: 'fr' },
    { name: 'Delhi', path: 'delhi', lang: 'hi', onlyQuality: 'Hindi' },
    { name: 'Cancun', path: 'cancun', lang: 'es' }
];
const MOVY_LANG_NAMES = { en: '', de: 'German', fr: 'French', hi: 'Hindi', es: 'Spanish' };

async function movyFetch(url, options, timeoutMs) {
    let timer;
    try {
        return await Promise.race([
            fetch(url, Object.assign({ timeoutMs: timeoutMs }, options || {})),
            new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Movy request timed out')), timeoutMs); })
        ]);
    } finally { if (timer !== undefined) clearTimeout(timer); }
}

async function movyJson(url, headers, timeoutMs) {
    const response = await movyFetch(url, { headers: Object.assign({ 'User-Agent': MOVY_UA, Accept: 'application/json' }, headers || {}) }, timeoutMs);
    if (!response.ok) throw new Error('Movy HTTP ' + response.status);
    return response.json();
}

// ---- stream cipher (port of the vidy.st player's decodeSources) ----
const MOVY_K = [1116352408, 1899447441, 3049323471, 3921009573, 961987163, 1508970993, 2453635748, 2870763221,
    3624381080, 310598401, 607225278, 1426881987, 1925078388, 2162078206, 2614888103, 3248222580];
const MOVY_MAGIC = [109, 118, 109, 49]; // "mvm1"

function movyMix(e) {
    e >>>= 0; e ^= e >>> 16; e = Math.imul(e, 2246822507) >>> 0; e ^= e >>> 13; e = Math.imul(e, 3266489909) >>> 0;
    return (e ^ (e >>> 16)) >>> 0;
}
function movyRotl(e, t) { e >>>= 0; t &= 31; return t === 0 ? e : ((e << t) | (e >>> (32 - t))) >>> 0; }

function movyKeyState(seed, mediaId) {
    // The player also has an RC4-style branch for odd-length seeds, but its selector (n*(n+1) odd)
    // can never be true, so only this branch is ever used.
    let h = 2166136261;
    for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619) >>> 0;
    const table = new Array(61);
    let s = movyMix(movyMix(h) ^ movyMix(((mediaId >>> 0) ^ 2654435769) >>> 0)) >>> 0;
    for (let e = 0; e < 8; e++) {
        const t = s % 61;
        s = movyRotl((s + 2654435769) >>> 0, 7 + (7 & e));
        table[t] = (s ^ movyMix(s)) >>> 0;
        s = movyMix((s + t) >>> 0);
    }
    return { table: table, acc: movyMix(2779096485 ^ s) >>> 0 };
}

function movyNextWord(state, counter) {
    const table = state.table;
    let n = state.acc;
    const d = n % 61;
    const present = 0 - Number(d in table);
    const i = table[d] >>> 0;
    const s = (i ^ (Math.imul(2654435769, counter + 1) >>> 0)) >>> 0;
    let l = (((n ^ s) >>> 0) | ((n & s & present) >>> 0)) >>> 0;
    l = (movyRotl((l + n) >>> 0, 31 & d) ^ movyRotl(n, 31 & Math.imul(d, 7))) >>> 0;
    n = movyMix((l + 2654435769) >>> 0);
    table[d] = n >>> 0;
    state.acc = n;
    return n >>> 0;
}

function movyUtf8(bytes) {
    let out = '';
    for (let i = 0; i < bytes.length;) {
        const b = bytes[i++];
        let cp;
        if (b < 0x80) cp = b;
        else if (b < 0xE0) cp = ((b & 0x1F) << 6) | (bytes[i++] & 0x3F);
        else if (b < 0xF0) cp = ((b & 0x0F) << 12) | ((bytes[i++] & 0x3F) << 6) | (bytes[i++] & 0x3F);
        else cp = ((b & 0x07) << 18) | ((bytes[i++] & 0x3F) << 12) | ((bytes[i++] & 0x3F) << 6) | (bytes[i++] & 0x3F);
        if (cp > 0xFFFF) { cp -= 0x10000; out += String.fromCharCode(0xD800 + (cp >> 10), 0xDC00 + (cp & 0x3FF)); }
        else out += String.fromCharCode(cp);
    }
    return out;
}

function movyDecode(body, seed, mediaId) {
    const b64 = String(body).trim().replace(/-/g, '+').replace(/_/g, '/');
    const raw = atob(b64 + '==='.slice((b64.length + 3) % 4));
    const bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    const state = movyKeyState(seed, mediaId);
    let counter = 0;
    for (let e = 0; e < bytes.length;) {
        const w = movyNextWord(state, counter++);
        bytes[e] ^= w & 255; e++;
        if (e < bytes.length) { bytes[e] ^= (w >>> 8) & 255; e++; }
        if (e < bytes.length) { bytes[e] ^= (w >>> 16) & 255; e++; }
        if (e < bytes.length) { bytes[e] ^= (w >>> 24) & 255; e++; }
    }
    for (let i = 0; i < MOVY_MAGIC.length; i++) if (bytes[i] !== MOVY_MAGIC[i]) throw new Error('Movy: bad seed or payload');
    return JSON.parse(movyUtf8(bytes.subarray(MOVY_MAGIC.length)));
}

// ---- link checking ----
function movyResolve(base, ref) {
    try { return new URL(ref, base).toString(); } catch (_) { return ref; }
}

async function movyText(response, timeoutMs) {
    let timer;
    try {
        return await Promise.race([
            response.text(),
            new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Movy body timed out')), timeoutMs); })
        ]);
    } finally { if (timer !== undefined) clearTimeout(timer); }
}

// Returns the playable duration in seconds (0 when it cannot be determined but the link answers),
// or -1 when the link is dead.
async function movyProbe(url, headers) {
    try {
        // Ask for a small range first: the runtime buffers whole bodies, and some servers hand out
        // extension-less progressive files (e.g. mbph.../mp4/...) that must not be downloaded.
        let response = await movyFetch(url, { headers: Object.assign({ 'User-Agent': MOVY_UA, Range: 'bytes=0-4095' }, headers) }, 8000);
        if (!response.ok) return { duration: -1 };
        const contentType = String(response.headers.get('content-type') || '').toLowerCase();
        if (/^video\/|octet-stream|matroska/.test(contentType) && !/mpegurl|dash/.test(contentType)) return { duration: 0, type: /matroska/.test(contentType) ? 'mkv' : 'mp4' };
        let text = (await movyText(response, 8000)).replace(/^﻿/, '').trimStart();
        if (response.status === 206 && (text.startsWith('#EXTM3U') || text.startsWith('<'))) {
            // A manifest cut by the range: fetch it whole.
            response = await movyFetch(url, { headers: Object.assign({ 'User-Agent': MOVY_UA }, headers) }, 8000);
            if (!response.ok) return { duration: -1 };
            text = (await movyText(response, 8000)).replace(/^﻿/, '').trimStart();
        }
        if (text.startsWith('<?xml') || text.startsWith('<MPD')) {
            const m = text.match(/mediaPresentationDuration="PT(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)S)?"/);
            if (!m) return { duration: 0, type: 'mpd' };
            return { duration: Number(m[1] || 0) * 3600 + Number(m[2] || 0) * 60 + Number(m[3] || 0), type: 'mpd' };
        }
        if (!text.startsWith('#EXTM3U')) return { duration: -1 };
        let playlist = text, playlistUrl = url;
        if (/#EXT-X-STREAM-INF/.test(text)) {
            const lines = text.split(/\r?\n/);
            const idx = lines.findIndex(line => line.startsWith('#EXT-X-STREAM-INF'));
            const variant = idx >= 0 ? lines.slice(idx + 1).find(line => line.trim() && !line.startsWith('#')) : null;
            if (!variant) return { duration: 0, type: 'm3u8' };
            playlistUrl = movyResolve(url, variant.trim());
            const vr = await movyFetch(playlistUrl, { headers: Object.assign({ 'User-Agent': MOVY_UA }, headers) }, 8000);
            if (!vr.ok) return { duration: -1 };
            playlist = await movyText(vr, 8000);
        }
        let total = 0;
        const re = /#EXTINF:([\d.]+)/g;
        let m;
        while ((m = re.exec(playlist))) total += Number(m[1]);
        return { duration: total, type: 'm3u8' };
    } catch (_) { return { duration: -1 }; }
}

async function movyCheck(url, minSeconds) {
    if (/\.mp4(\?|$)/i.test(url)) {
        for (const headers of [MOVY_HEADERS, {}]) {
            try {
                const r = await movyFetch(url, { headers: Object.assign({ 'User-Agent': MOVY_UA, Range: 'bytes=0-1' }, headers) }, 8000);
                if (r.status === 200 || r.status === 206) return { headers: headers, type: 'mp4' };
            } catch (_) {}
        }
        return null;
    }
    for (const headers of [MOVY_HEADERS, {}]) {
        const probe = await movyProbe(url, headers);
        if (probe.duration < 0) continue;
        // A short VOD playlist is a truncated/wrong file (seen on some servers): reject it.
        if (probe.duration > 0 && probe.duration < minSeconds) return null;
        return { headers: headers, type: probe.type || 'm3u8', duration: probe.duration };
    }
    return null;
}

function movyQuality(value) {
    const match = String(value || '').match(/(2160|1440|1080|720|480|360)p?/i);
    if (match) return match[1] + 'p';
    return /4k/i.test(String(value)) ? '2160p' : 'Auto';
}

async function getStreams(id, mediaType, season, episode) {
    const type = mediaType === 'movie' ? 'movie' : (mediaType === 'tv' || mediaType === 'series') ? 'tv' : null;
    const tmdbId = String(id || '').replace(/^tmdb:/, '');
    if (!type || !/^\d+$/.test(tmdbId)) return [];
    season = Number(season); episode = Number(episode);
    if (type === 'tv' && (!(season >= 1) || !(episode >= 1))) return [];
    const key = (typeof globalThis.TMDB_API_KEY === 'string' && globalThis.TMDB_API_KEY.trim()) || MOVY_TMDB_KEY;

    try {
        const tmdbBase = 'https://api.themoviedb.org/3/' + type + '/' + tmdbId;
        const [detail, ep, seedBody] = await Promise.all([
            movyJson(tmdbBase + '?api_key=' + key + (type === 'tv' ? '&append_to_response=external_ids' : ''), null, 4000),
            type === 'tv' ? movyJson(tmdbBase + '/season/' + season + '/episode/' + episode + '?api_key=' + key, null, 4000).catch(() => null) : null,
            movyJson(MOVY_API + '/seed?mediaId=' + tmdbId, MOVY_HEADERS, 4000)
        ]);
        const seed = seedBody && seedBody.seed;
        if (!seed) return [];
        const title = String(detail.title || detail.name || '');
        const originalTitle = String(detail.original_title || detail.original_name || '');
        const year = String(detail.release_date || detail.first_air_date || '').slice(0, 4);
        const imdbId = type === 'tv' ? (detail.external_ids && detail.external_ids.imdb_id) || '' : detail.imdb_id || '';
        if (!title) return [];
        const runtime = Number(type === 'movie' ? detail.runtime : (ep && ep.runtime) || (detail.episode_run_time || [])[0]) || 0;
        const minSeconds = Math.max(type === 'movie' ? 40 * 60 : 15 * 60, runtime * 60 * 0.75);
        const displayTitle = title + (year ? ' (' + year + ')' : '')
            + (type === 'tv' ? ' · S' + String(season).padStart(2, '0') + 'E' + String(episode).padStart(2, '0') + (ep && ep.name ? ' ' + ep.name : '') : '');

        const perServer = await Promise.all(MOVY_SERVERS.map(async server => {
            const params = {
                // The player URI-encodes the title itself before the query string encodes it again.
                title: encodeURIComponent(title), mediaType: type, year: year,
                episodeId: String(type === 'tv' ? episode : 1), seasonId: String(type === 'tv' ? season : 1),
                tmdbId: tmdbId, imdbId: imdbId, enc: '2', seed: seed
            };
            if (type === 'tv' && detail.number_of_seasons) params.totalSeasons = String(detail.number_of_seasons);
            if (server.altTitle && originalTitle && originalTitle !== title) params.altTitle = encodeURIComponent(originalTitle);
            Object.assign(params, server.extra || {});
            const query = Object.keys(params).map(k => k + '=' + encodeURIComponent(params[k])).join('&');
            try {
                const response = await movyFetch(MOVY_API + '/' + server.path + '/sources?' + query,
                    { headers: Object.assign({ 'User-Agent': MOVY_UA, Accept: 'application/json' }, MOVY_HEADERS) }, 2800);
                if (!response.ok) return [];
                let body = await movyText(response, 2800);
                try { const parsed = JSON.parse(body); if (typeof parsed !== 'string') return []; body = parsed; } catch (_) {}
                const data = movyDecode(body, seed, Number(tmdbId));
                let sources = (Array.isArray(data.sources) ? data.sources : []).filter(src => src && /^https?:\/\//i.test(String(src.url || '')));
                if (server.onlyQuality) sources = sources.filter(src => src.quality === server.onlyQuality);
                // Miami/Boise list every rendition of one master; prefer the master playlist.
                if (data.playlist && /^https?:\/\//i.test(data.playlist) && sources.length > 1) {
                    const best = sources.map(src => movyQuality(src.quality)).sort((a, b) => parseInt(b) - parseInt(a))[0];
                    sources = [{ url: data.playlist, quality: best === '2160p' ? '2160p' : best }];
                }
                const subtitles = (Array.isArray(data.subtitles) ? data.subtitles : [])
                    .filter(track => track && /^https?:\/\//i.test(String(track.url || '')))
                    .map(track => ({ url: track.url, language: track.lang || track.language || 'und', name: track.language || track.lang || 'Subtitle', headers: Object.assign({}, MOVY_HEADERS) }));
                const checked = await Promise.all(sources.map(async src => {
                    // Speed (2026-12): a check still running 3.2 s after the request started keeps
                    // the link (unverified, site headers) instead of holding back the answer.
                    const fallback = { headers: MOVY_HEADERS, type: /\.mp4(\?|$)/i.test(src.url) ? 'mp4' : 'm3u8', unverified: true };
                    const ok = await __msBy(movyCheck(src.url, minSeconds), Math.min(3200, Date.now() - __msStart + 800), fallback);
                    if (!ok) return null;
                    const quality = movyQuality(src.quality);
                    const hostLabel = quality === 'Auto' && src.quality && !/auto/i.test(src.quality) ? String(src.quality) : '';
                    const langName = MOVY_LANG_NAMES[server.lang];
                    return {
                        name: 'Movy · ' + server.name + (hostLabel ? ' · ' + hostLabel : '') + (langName ? ' · ' + langName : ''),
                        title: displayTitle + (ok.unverified ? ' · unverified' : ''),
                        url: src.url,
                        quality: quality,
                        type: ok.type,
                        language: server.lang,
                        headers: Object.assign({}, ok.headers),
                        subtitles: subtitles,
                        provider: 'Movy'
                    };
                }));
                return checked.filter(Boolean);
            } catch (_) { return []; }
        }));

        const seen = new Set();
        const all = [].concat.apply([], perServer).filter(stream => !seen.has(stream.url) && seen.add(stream.url));
        // Checked links first.
        return all.filter(s => !/ · unverified$/.test(s.title)).concat(all.filter(s => / · unverified$/.test(s.title)));
    } catch (_) { return []; }
}

module.exports = { getStreams };

// --- Morrow: speed budget (shared snippet, keep identical across providers) ---
// Each request starts a clock; slow steps are cut at a deadline measured from that start
// (a link check still running then counts as "unverified" instead of holding the answer back).
var __msStart = Date.now();
function __msLeft(ms) { return Math.max(0, ms - (Date.now() - __msStart)); }
function __msSleep(ms) { return new Promise(function (resolve) { setTimeout(resolve, Math.max(0, ms)); }); }
function __msBy(promise, deadlineMs, fallback) {
  var timer;
  return Promise.race([
    Promise.resolve(promise),
    new Promise(function (resolve) { timer = setTimeout(function () { resolve(fallback); }, Math.max(300, __msLeft(deadlineMs))); })
  ]).then(function (value) { clearTimeout(timer); return value; });
}
(function () {
  if (typeof module === "undefined" || !module.exports || typeof module.exports.getStreams !== "function") return;
  var inner = module.exports.getStreams;
  module.exports.getStreams = function () { __msStart = Date.now(); return inner.apply(this, arguments); };
})();
// --- end speed budget ---

// --- Morrow: quality labels (shared snippet, keep identical across providers) ---
// Every stream gets a real quality: HLS streams without one are read from the master playlist's
// highest RESOLUTION (width counts too: 1920x800 is 1080p), files from their name. A server that
// (same name and language) that has a >=720p stream drops its 480p/360p copies, and the list is sorted best quality first.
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
      if (isHls(st) && probes < 16) {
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
      var kept = list.filter(function (st) {
        if (!st || typeof st !== "object") return true;
        var r = RANK[st.quality] || 0;
        return !(r && r <= 2 && bestBy[serverKey(st)] >= 3);
      });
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
