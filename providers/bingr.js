// Bingr 1.0.0 (2026-12) — bingr.st. Bingr's player is its own embed site vidly.pro (the "API"
// link in its footer). The embed page server-renders a session token plus a "sealed" payload
// (v1.<base64url nonce|ciphertext>, a small xorshift stream cipher keyed by a constant in the
// player bundle) with the first server's streams; /api/sources?kind=..&provider=..&t=<token>
// returns the same sealed format for every other server (Edge, Prism, Flux, Nimbus, Comet,
// Citadel, Ember). Streams are plain HLS that play without extra headers.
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

const VIDLY_BASE = 'https://vidly.pro';
const VIDLY_SEAL_KEY = 'vY7#qL2!mZ9@wK4$';
const VIDLY_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const VIDLY_LANGS = {
    english: 'en', original: 'und', hindi: 'hi', tamil: 'ta', telugu: 'te', french: 'fr', german: 'de', spanish: 'es',
    latino: 'es', italian: 'it', portuguese: 'pt', russian: 'ru', ukr: 'uk', ukrainian: 'uk', arabic: 'ar',
    turkish: 'tr', japanese: 'ja', korean: 'ko', chinese: 'zh', indonesian: 'id', polish: 'pl', bengali: 'bn'
};

async function vidlyFetch(url, options, timeoutMs) {
    let timer;
    try {
        return await Promise.race([
            fetch(url, Object.assign({ timeoutMs: timeoutMs }, options || {})),
            new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Vidly request timed out')), timeoutMs); })
        ]);
    } finally { if (timer !== undefined) clearTimeout(timer); }
}

function vidlyUtf8(bytes) {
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

// Port of the player's unseal(): FNV-seeded 4-word state, keystream XOR, JSON payload.
function vidlyUnseal(payload) {
    const text = String(payload || '').trim();
    if (!text.startsWith('v1.')) throw new Error('Vidly: not a sealed payload');
    const raw = atob(text.slice(3).replace(/-/g, '+').replace(/_/g, '/'));
    const all = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) all[i] = raw.charCodeAt(i);
    const nonce = all.subarray(0, 12);
    const data = all.slice(12);
    const state = [];
    for (let n = 0; n < 4; n++) {
        let h = (0x811c9dc5 ^ Math.imul(0x9e3779b9, n)) >>> 0;
        for (let i = 0; i < VIDLY_SEAL_KEY.length; i++) h = Math.imul(h ^ VIDLY_SEAL_KEY.charCodeAt(i), 0x1000193) >>> 0;
        for (let i = 0; i < nonce.length; i++) h = Math.imul(h ^ nonce[i], 0x1000193) >>> 0;
        state.push(h);
    }
    let [a, b, c, d] = state;
    let word = 0;
    for (let i = 0; i < data.length; i++) {
        if ((i & 3) === 0) {
            c >>>= 0; d >>>= 0;
            let t = ((a >>>= 0) + (b >>>= 0)) | 0;
            a = b ^ (b >>> 9);
            b = (c + (c << 3)) | 0;
            c = ((c << 21) | (c >>> 11));
            d = (d + 1) | 0;
            t = (t + d) | 0;
            c = (c + t) | 0;
            word = t >>> 0;
        }
        data[i] ^= (word >>> ((i & 3) * 8)) & 255;
    }
    return JSON.parse(vidlyUtf8(data));
}

function vidlyLanguage(label) {
    const key = String(label || '').toLowerCase().replace(/\s*sub$/, '').trim();
    if (!key) return 'und';
    if (/\bsub\b/i.test(String(label))) return 'und'; // "<Lang> sub": original audio with burned/added subs
    return VIDLY_LANGS[key] || 'und';
}

function vidlyQuality(value) {
    const match = String(value || '').match(/(2160|1440|1080|720|480|360)p?/i);
    return match ? match[1] + 'p' : (/4k/i.test(String(value)) ? '2160p' : 'Auto');
}

async function vidlyAlive(stream) {
    try {
        if (stream.type === 'mp4') {
            const response = await vidlyFetch(stream.url, { headers: { 'User-Agent': VIDLY_UA, Range: 'bytes=0-1' } }, 8000);
            return response.status === 200 || response.status === 206;
        }
        const response = await vidlyFetch(stream.url, { headers: { 'User-Agent': VIDLY_UA } }, 8000);
        if (!response.ok) return false;
        return (await response.text()).replace(/^\uFEFF/, '').trimStart().startsWith('#EXTM3U');
    } catch (_) { return false; }
}

async function getStreams(id, mediaType, season, episode) {
    const kind = mediaType === 'movie' ? 'movie' : (mediaType === 'tv' || mediaType === 'series') ? 'tv' : null;
    const tmdbId = String(id || '').replace(/^tmdb:/, '');
    if (!kind || !/^\d+$/.test(tmdbId)) return [];
    season = Number(season); episode = Number(episode);
    if (kind === 'tv' && (!(season >= 1) || !(episode >= 1))) return [];

    try {
        const path = kind === 'movie' ? '/movie/' + tmdbId : '/tv/' + tmdbId + '/' + season + '/' + episode;
        const pageResponse = await vidlyFetch(VIDLY_BASE + path, { headers: { 'User-Agent': VIDLY_UA, Accept: 'text/html' } }, 4000);
        if (!pageResponse.ok) return [];
        const html = await pageResponse.text();
        const tokenMatch = html.match(/\\"token\\":\\"([^"\\]+)/);
        const sealedMatch = html.match(/\\"sealed\\":\\"(v1\.[A-Za-z0-9_-]+)/);
        if (!tokenMatch || !sealedMatch) return [];
        const token = tokenMatch[1];
        const initial = vidlyUnseal(sealedMatch[1]);
        const titleMatch = html.match(/\\"title\\":\\"([^"\\]+)/);
        const yearMatch = html.match(/\\"year\\":\\?"?(\d{4})/);
        const baseTitle = (titleMatch ? titleMatch[1] + (yearMatch ? ' (' + yearMatch[1] + ')' : '') : 'TMDB ' + tmdbId)
            + (kind === 'tv' ? ' · S' + String(season).padStart(2, '0') + 'E' + String(episode).padStart(2, '0') : '');

        const servers = Array.isArray(initial.servers) ? initial.servers : [];
        const firstId = initial.provider && initial.provider.id;
        // Speed (2026-12): servers that have not answered 3 s after the request started are
        // skipped, and link checks still running at 3.3 s keep their link (unverified).
        const perServer = await Promise.all(servers.map(server => __msBy((async () => {
            if (server.id === firstId) return { server, streams: initial.streams || [] };
            const params = 'kind=' + kind + '&provider=' + encodeURIComponent(server.id) + '&t=' + encodeURIComponent(token)
                + '&tmdb=' + tmdbId + (kind === 'tv' ? '&s=' + season + '&e=' + episode : '');
            try {
                const response = await vidlyFetch(VIDLY_BASE + '/api/sources?' + params, { headers: { 'User-Agent': VIDLY_UA, Referer: VIDLY_BASE + path } }, 3500);
                if (!response.ok) return { server, streams: [] };
                const body = vidlyUnseal(await response.text());
                return { server, streams: Array.isArray(body.streams) ? body.streams : [] };
            } catch (_) { return { server, streams: [] }; }
        })(), 3000, { server, streams: [] })));

        const seen = new Set();
        const candidates = [];
        for (const entry of perServer) {
            for (const item of entry.streams) {
                const url = String(item && item.url || '');
                if (!/^https?:\/\//i.test(url) || seen.has(url)) continue;
                seen.add(url);
                const type = item.type === 'mp4' || /\.mp4(\?|$)/i.test(url) ? 'mp4' : 'm3u8';
                const serverLabel = String(entry.server.label || entry.server.id);
                const rawLabel = String(item.label || '');
                const label = item.language ? item.language + ' · ' + vidlyQuality(item.quality) : (rawLabel.indexOf(serverLabel) === 0 ? '' : rawLabel);
                const subtitles = (Array.isArray(item.subtitles) ? item.subtitles : [])
                    .filter(track => track && /^https?:\/\//i.test(String(track.url || '')))
                    .map(track => ({ url: track.url, language: track.lang || 'und', name: track.label || track.lang || 'Subtitle' }));
                candidates.push({
                    name: 'Bingr · ' + serverLabel + (label ? ' · ' + label : ''),
                    title: baseTitle,
                    url,
                    quality: vidlyQuality(item.quality),
                    type,
                    language: vidlyLanguage(item.language),
                    subtitles,
                    provider: 'Bingr'
                });
            }
        }
        const alive = await Promise.all(candidates.map(c => __msBy(vidlyAlive(c), Math.min(3300, Date.now() - __msStart + 700), true)));
        return candidates.filter((_, i) => alive[i]);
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
