// Play4u 1.0.0 (2026-12) — play4u.org, a self-hosted IMDb-keyed catalogue (many Hindi dubs).
// Flow: TMDB -> IMDb id -> /watch/<imdb> or /series/<imdb>/s-XX/ep-XX. The page embeds
// __PA_PLAY__ / __PA_SERIES__ JSON whose HLS URLs are "sealed" (base64url + XOR with the page's
// __PA_SEAL_KEY__). The HLS master is multi-audio (often Hindi + English), up to 1080p.
// The CDN answers only with the play4u page as Referer.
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

const P4_BASE = 'https://play4u.org';
const P4_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const P4_TMDB_KEY = (typeof globalThis !== 'undefined' && globalThis.TMDB_API_KEY) || '439c478a771f35c05022f9feabcca01c';
const P4_LANGS = { hi: 'Hindi', en: 'English', ta: 'Tamil', te: 'Telugu', ml: 'Malayalam', kn: 'Kannada', bn: 'Bengali', ja: 'Japanese', ko: 'Korean' };

function p4Timed(url, options, ms) {
    let timer;
    return Promise.race([
        fetch(url, Object.assign({ timeoutMs: ms }, options || {})),
        new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Play4u timeout')), ms); })
    ]).finally(() => clearTimeout(timer));
}

async function p4Text(url, headers, ms) {
    const res = await p4Timed(url, { headers }, ms || 8000);
    return res && res.ok ? await res.text() : '';
}

function p4Unseal(value, key) {
    const s = String(value || '').trim();
    if (s.indexOf('pa!~') !== 0) return s;
    let b = s.slice(4).replace(/-/g, '+').replace(/_/g, '/');
    while (b.length % 4) b += '=';
    let raw;
    try { raw = atob(b); } catch (_) { return ''; }
    let out = '';
    for (let i = 0; i < raw.length; i++) out += String.fromCharCode(raw.charCodeAt(i) ^ key.charCodeAt(i % key.length));
    return out;
}

async function p4Imdb(tmdb, isTv) {
    const url = 'https://api.themoviedb.org/3/' + (isTv ? 'tv' : 'movie') + '/' + tmdb + '/external_ids?api_key=' + P4_TMDB_KEY;
    try {
        const res = await p4Timed(url, { headers: { Accept: 'application/json' } }, 8000);
        const j = res.ok ? await res.json() : null;
        return j && /^tt\d+$/.test(j.imdb_id || '') ? j.imdb_id : '';
    } catch (_) { return ''; }
}

function p4Pad(n) { n = Number(n) || 1; return n < 10 ? '0' + n : String(n); }

function p4Master(text) {
    let best = 0;
    String(text || '').replace(/RESOLUTION=(\d+)x(\d+)/g, (_, w, h) => {
        w = Number(w); h = Number(h);
        best = Math.max(best, w >= 3200 || h >= 1500 ? 2160 : w >= 1700 || h >= 950 ? 1080 : w >= 1100 || h >= 650 ? 720 : 480);
        return _;
    });
    const audio = [];
    String(text || '').replace(/TYPE=AUDIO[^\n]*?LANGUAGE="([^"]+)"/g, (_, l) => { const n = P4_LANGS[l.toLowerCase()] || l.toUpperCase(); if (audio.indexOf(n) < 0) audio.push(n); return _; });
    return { quality: best ? best + 'p' : '', audio };
}

async function getStreams(id, mediaType, season, episode) {
    const tmdb = String(id || '').replace(/^tmdb:/, '');
    const isTv = mediaType === 'tv' || mediaType === 'series';
    const s = Number(season), e = Number(episode);
    if (!/^\d+$/.test(tmdb) || (isTv && !(s >= 1 && e >= 1))) return [];
    try {
        const imdb = await p4Imdb(tmdb, isTv);
        if (!imdb) return [];
        const pageUrl = isTv ? P4_BASE + '/series/' + imdb + '/s-' + p4Pad(s) + '/ep-' + p4Pad(e) : P4_BASE + '/watch/' + imdb;
        const html = await p4Text(pageUrl, { 'User-Agent': P4_UA, Accept: 'text/html', Referer: P4_BASE + '/' }, 9000);
        if (!html) return [];
        const key = (html.match(/__PA_SEAL_KEY__\s*=\s*"([^"]*)"/) || [])[1] || 'pa4u-stream-seal-v1';
        const blob = isTv
            ? (html.match(/__PA_SERIES__\s*=\s*(\{[\s\S]*?\});\s*(?:window\.|function|const |var |!function)/) || [])[1]
            : (html.match(/__PA_PLAY__\s*=\s*(\{[\s\S]*?\});\s*window\./) || [])[1];
        if (!blob) return [];
        let data;
        try { data = JSON.parse(blob); } catch (_) { return []; }
        const items = [];
        let title = '';
        if (isTv) {
            if (String(data.imdb_id || data.key || '') !== imdb) return [];
            const ep = data.seasons && data.seasons[String(s)] && data.seasons[String(s)].episodes && data.seasons[String(s)].episodes[String(e)];
            const hls = ep && ep.hls ? ep.hls : (Number(data.season) === s && Number(data.episode) === e ? data.hls : '');
            if (hls) items.push({ url: p4Unseal(hls, key), label: '' });
            title = (data.title || '') + ' S' + s + ' E' + e + (ep && ep.title ? ' · ' + ep.title : '');
        } else {
            const movie = data.movie || {};
            if (movie.imdb_id && movie.imdb_id !== imdb) return [];
            (Array.isArray(data.streams) ? data.streams : []).forEach(st => {
                const u = p4Unseal(st.m3u8_url || st.video_url || '', key);
                if (u) items.push({ url: u, label: st.label || st.version_slug || st.print_name || '' });
            });
            title = (movie.title || '') + (movie.release_date ? ' (' + String(movie.release_date).slice(0, 4) + ')' : '');
        }
        const headers = { 'User-Agent': P4_UA, Referer: pageUrl, Origin: P4_BASE };
        const seen = {};
        const out = await Promise.all(items.filter(it => /^https?:\/\//i.test(it.url) && !seen[it.url] && (seen[it.url] = 1)).slice(0, 4).map(async (it) => {
            const master = await p4Text(it.url, headers, 6000).catch(() => '');
            if (!/^\s*#EXTM3U/.test(master)) return null;
            const info = p4Master(master);
            const quality = info.quality || 'Auto';
            const hindi = info.audio.indexOf('Hindi') >= 0;
            return {
                name: 'Play4u' + (it.label ? ' ' + it.label : '') + ' ' + quality,
                title: title + '\n' + [quality, 'HLS', info.audio.length ? 'Audio: ' + info.audio.join(', ') : ''].filter(Boolean).join(' · '),
                url: it.url,
                quality,
                type: 'm3u8',
                headers,
                language: hindi ? 'hi' : (info.audio.length === 1 && info.audio[0] === 'English' ? 'en' : 'und'),
                behaviorHints: { morrowCheck: 'ok', seekable: true }
            };
        }));
        return out.filter(Boolean);
    } catch (_) { return []; }
}

module.exports = { getStreams };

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
