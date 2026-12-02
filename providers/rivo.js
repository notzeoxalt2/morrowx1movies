// Rivo 1.0.0 (2026-12) — rivo.st. The site's "direct" player lives on f.rivo.st and exposes a
// plain JSON API: /api/servers lists the servers, /api/source/{movie|tv}/{tmdbId}?server=N returns
// HLS sources (proxied through *.rivo.st) plus OpenSubtitles tracks. No TMDB lookups needed.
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

const RIVO_PLAYER = 'https://f.rivo.st';
const RIVO_HEADERS = { Referer: RIVO_PLAYER + '/', Origin: RIVO_PLAYER };
const RIVO_FALLBACK_SERVERS = [
    { id: '1', label: 'Oracle' }, { id: '2', label: 'Phoenix' }, { id: '3', label: 'Kraken' }, { id: '4', label: 'Titan' }
];

async function rivoFetch(url, options, timeoutMs) {
    let timer;
    try {
        return await Promise.race([
            fetch(url, Object.assign({ timeoutMs: timeoutMs }, options || {})),
            new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Rivo request timed out')), timeoutMs); })
        ]);
    } finally { if (timer !== undefined) clearTimeout(timer); }
}

async function rivoJson(url, timeoutMs) {
    const response = await rivoFetch(url, { headers: Object.assign({ Accept: 'application/json' }, RIVO_HEADERS) }, timeoutMs);
    if (!response.ok) throw new Error('Rivo HTTP ' + response.status);
    return response.json();
}

// A source is only listed when its playlist actually answers with an HLS manifest.
async function rivoPlaylistAlive(url) {
    try {
        const response = await rivoFetch(url, { headers: RIVO_HEADERS }, 8000);
        if (!response.ok) return false;
        const text = (await response.text()).replace(/^﻿/, '').trimStart();
        return text.startsWith('#EXTM3U');
    } catch (_) { return false; }
}

async function rivoFileAlive(url) {
    try {
        const response = await rivoFetch(url, { headers: Object.assign({ Range: 'bytes=0-1' }, RIVO_HEADERS) }, 8000);
        return response.status === 200 || response.status === 206;
    } catch (_) { return false; }
}

// b.rivo.st/proxy?u=<base64url upstream> — the upstream playlist name carries the resolution.
function rivoUpstreamHint(url) {
    const match = String(url || '').match(/[?&]u=([A-Za-z0-9_-]+)/);
    if (!match) return '';
    try { return atob(match[1].replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((match[1].length + 3) % 4)); } catch (_) { return ''; }
}

function rivoQuality(value, url) {
    const hint = rivoUpstreamHint(url).match(/\/(2160|1440|1080|720|480|360)p\.m3u8/);
    if (hint) return hint[1] + 'p';
    const text = String(value || '');
    const match = text.match(/(2160|1440|1080|720|480|360)p?/i);
    if (match) return match[1] + 'p';
    if (/4k/i.test(text)) return '2160p';
    return 'Auto';
}

async function getStreams(id, mediaType, season, episode) {
    const type = mediaType === 'movie' ? 'movie' : (mediaType === 'tv' || mediaType === 'series') ? 'tv' : null;
    const tmdbId = String(id || '').replace(/^tmdb:/, '');
    if (!type || !/^\d+$/.test(tmdbId)) return [];
    season = Number(season); episode = Number(episode);
    if (type === 'tv' && (!(season >= 1) || !(episode >= 1))) return [];

    try {
        const query = type === 'tv' ? '?s=' + season + '&e=' + episode + '&' : '?';
        const [serverList, meta] = await Promise.all([
            rivoJson(RIVO_PLAYER + '/api/servers?v=7', 3000).then(body => body && Array.isArray(body.servers) && body.servers.length ? body.servers : RIVO_FALLBACK_SERVERS).catch(() => RIVO_FALLBACK_SERVERS),
            rivoJson(RIVO_PLAYER + '/api/meta/' + type + '/' + tmdbId, 3000).catch(() => null)
        ]);
        const baseTitle = (meta && meta.title ? meta.title + (meta.year ? ' (' + meta.year + ')' : '') : 'TMDB ' + tmdbId)
            + (type === 'tv' ? ' · S' + String(season).padStart(2, '0') + 'E' + String(episode).padStart(2, '0') : '');

        const subtitleMap = new Map();
        // Speed (2026-12): a server whose answer is not ready 4.3 s after the request started is
        // skipped, and link checks still running then keep their link (unverified).
        const perServer = await Promise.all(serverList.map(server => __msBy((async () => {
            try {
                const body = await rivoJson(RIVO_PLAYER + '/api/source/' + type + '/' + tmdbId + query + 'server=' + encodeURIComponent(server.id), 3800);
                for (const track of Array.isArray(body.subtitles) ? body.subtitles : []) {
                    const url = String(track && track.url || '');
                    if (!/^https?:\/\//i.test(url) || subtitleMap.has(url)) continue;
                    subtitleMap.set(url, { url: url, language: track.lang || 'und', name: (track.label || track.lang || 'Subtitle') + (track.sdh ? ' (SDH)' : '') });
                }
                const sources = (Array.isArray(body.sources) ? body.sources : []).filter(src => src && /^https?:\/\//i.test(String(src.url || '')));
                const checked = await Promise.all(sources.map(async src => {
                    const isHls = src.kind === 'hls' || /\.m3u8|m3u8-proxy|\/proxy\?/i.test(src.url);
                    const alive = await __msBy(isHls ? rivoPlaylistAlive(src.url) : rivoFileAlive(src.url), 4200, true);
                    if (!alive) return null;
                    return {
                        name: 'Rivo · ' + (server.label || body.server || 'Server ' + server.id),
                        title: baseTitle,
                        url: src.url,
                        quality: rivoQuality(src.quality, src.url),
                        type: isHls ? 'm3u8' : 'mp4',
                        headers: Object.assign({}, RIVO_HEADERS),
                        provider: 'Rivo'
                    };
                }));
                return checked.filter(Boolean);
            } catch (_) { return []; }
        })(), 4300, [])));

        const subtitles = Array.from(subtitleMap.values());
        const streams = [].concat.apply([], perServer);
        for (const stream of streams) stream.subtitles = subtitles;
        return streams;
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
