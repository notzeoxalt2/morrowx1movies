// VidUP 1.0.0 (2026-12) — vidup.to TMDB embed (used by sweetfox.st, ghostflix.st and others).
// Flow: /movie/<tmdb> or /tv/<tmdb>/<s>/<e> page token -> enc-dec.app (the public helper Morrow
// already uses for vidlink/vidfast) -> server list -> per-server HLS on goldenkite.top (up to 4K).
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

const VU_BASE = 'https://vidup.to';
const VU_DEC = 'https://enc-dec.app/api';
const VU_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/139.0.0.0 Safari/537.36';

function vuTimed(url, options, ms) {
    let timer;
    return Promise.race([
        fetch(url, Object.assign({ timeoutMs: ms }, options || {})),
        new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('VidUP timeout')), ms); })
    ]).finally(() => clearTimeout(timer));
}

async function vuText(url, options, ms) {
    const res = await vuTimed(url, options, ms || 8000);
    return res && res.ok ? await res.text() : '';
}

function vuJson(text) { try { return JSON.parse(text); } catch (_) { return null; } }

function vuXhr(token) {
    const h = { 'User-Agent': VU_UA, Referer: VU_BASE + '/', 'X-Requested-With': 'XMLHttpRequest', Accept: '*/*' };
    if (token) h['X-CSRF-Token'] = token;
    return h;
}

async function vuEnc(text, stage) {
    const j = vuJson(await vuText(VU_DEC + '/enc-vidup?text=' + encodeURIComponent(text) + '&stage=' + stage, { headers: vuXhr() }, 8000));
    return j && j.status === 200 && j.result ? j.result : null;
}

async function vuDec(text) {
    if (!text) return null;
    const j = vuJson(await vuText(VU_DEC + '/dec-vidup', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }) }, 8000));
    return j && j.status === 200 ? j.result : null;
}

function vuQuality(master) {
    let best = 0;
    String(master || '').replace(/RESOLUTION=(\d+)x(\d+)/g, (_, w, h) => { best = Math.max(best, Number(h) >= 1500 || Number(w) >= 3200 ? 2160 : Number(h) >= 950 || Number(w) >= 1700 ? 1080 : Number(h) >= 650 ? 720 : 480); return _; });
    return best ? best + 'p' : '';
}

async function getStreams(id, mediaType, season, episode) {
    const tmdb = String(id || '').replace(/^tmdb:/, '');
    const isTv = mediaType === 'tv' || mediaType === 'series';
    if (!/^\d+$/.test(tmdb) || (isTv && !(Number(season) >= 0 && Number(episode) >= 1))) return [];
    const path = isTv ? '/tv/' + tmdb + '/' + Number(season) + '/' + Number(episode) : '/movie/' + tmdb;
    const started = Date.now();
    try {
        const page = await vuText(VU_BASE + path, { headers: { 'User-Agent': VU_UA, Referer: VU_BASE + '/', Accept: 'text/html,*/*' } }, 8000);
        const m = /\\"(?:en|token)\\":\\"(.*?)\\"/.exec(page) || /"(?:en|token)"\s*:\s*"([^"]+)"/.exec(page);
        if (!m) return [];
        let init = await vuEnc(m[1], 1);
        if (init && init.stage1) {
            const p1 = await vuText(init.stage1, { method: 'POST', headers: vuXhr(init.token) }, 8000);
            init = p1 ? await vuEnc(p1, 2) : null;
        }
        if (!init || !init.servers || !init.stream) return [];
        const postHeaders = vuXhr(init.token);
        const servers = await vuDec(await vuText(init.servers, { method: 'POST', headers: postHeaders }, 8000));
        if (!Array.isArray(servers)) return [];
        const playHeaders = { 'User-Agent': VU_UA, Referer: VU_BASE + '/', Origin: VU_BASE };
        // Slow servers are dropped once the whole lookup has taken ~9 s.
        const left = Math.max(1500, 9000 - (Date.now() - started));
        const found = await Promise.all(servers.slice(0, 6).map(server => Promise.race([vuServer(server), new Promise(r => setTimeout(() => r(null), left))])));
        const out = [], seen = {};
        found.forEach(s => { if (s && !seen[s.url]) { seen[s.url] = 1; out.push(s); } });
        return out;

        async function vuServer(server) {
            try {
                if (!server || !server.data) return null;
                const data = await vuDec(await vuText(String(init.stream).replace(/\/$/, '') + '/' + server.data, { method: 'POST', headers: postHeaders }, 8000));
                if (!data || !data.url || !/^https?:\/\//i.test(data.url)) return null;
                // Episode/title guard: the API echoes the TMDB id it served.
                if (data.tmdbId != null && String(data.tmdbId) !== tmdb) return null;
                const master = await vuText(data.url, { headers: playHeaders }, 6000).catch(() => '');
                const ok = /^\s*#EXTM3U/.test(master);
                if (!ok && /\.m3u8/i.test(data.url)) return null;
                const quality = vuQuality(master) || (/4K/i.test(server.description || '') ? '2160p' : '1080p');
                const audio = /original audio/i.test(server.description || '') ? 'Original audio' : String(server.description || '').split(',')[0];
                const label = (data.title || '') + (isTv ? ' S' + Number(season) + ' E' + Number(episode) : '');
                return {
                    name: 'VidUP ' + (server.name || 'Server') + ' ' + quality,
                    title: label + '\n' + [quality === '2160p' ? '2160p (4K)' : quality, 'HLS', audio].filter(Boolean).join(' · '),
                    url: data.url,
                    quality,
                    type: /\.m3u8/i.test(data.url) ? 'm3u8' : 'mp4',
                    headers: playHeaders,
                    subtitles: (Array.isArray(data.tracks) ? data.tracks : []).filter(t => t && /^https?:/i.test(t.file || t.url || '')).map(t => ({ url: t.file || t.url, language: t.language || t.label || 'und', name: t.label || t.language || 'Subtitle' })),
                    language: 'und',
                    behaviorHints: { morrowCheck: ok ? 'ok' : 'unknown', seekable: true }
                };
            } catch (_) { return null; }
        }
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
