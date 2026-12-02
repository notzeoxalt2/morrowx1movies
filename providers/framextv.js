// FrameXTV 1.0.0 (2026-12) — framextv.cc's public stream API (api.framextv.cc).
// One request per title returns its "Balloon" mirrors (direct HLS on s.fli.cx, up to 4K)
// plus OpenSubtitles tracks. Movies and TV by TMDB id; no tokens or crypto.
// Endpoint reference: VyseTV (gitlab.com/ayman707-ux/vysetv), GPL-3.0. Written from scratch;
// only the endpoint and request shape were taken from it.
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

var FRAMEX_SITE = 'https://framextv.cc';
var FRAMEX_API = 'https://api.framextv.cc/api/stream';
var FRAMEX_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Safari/537.36';
var FRAMEX_PLAY_HEADERS = { 'User-Agent': FRAMEX_UA, Referer: FRAMEX_SITE + '/', Origin: FRAMEX_SITE };
var FRAMEX_QUALITY_RANK = { '4K': 2160, '2160p': 2160, '1440p': 1440, '1080p': 1080, '720p': 720, '480p': 480, '360p': 360 };

function framexRank(quality) {
    var q = String(quality || '');
    if (FRAMEX_QUALITY_RANK[q]) return FRAMEX_QUALITY_RANK[q];
    var m = q.match(/(\d{3,4})/);
    return m ? Number(m[1]) : 0;
}

function framexQualityLabel(quality) {
    var q = String(quality || '').trim();
    if (/^(4k|2160p?)$/i.test(q)) return '2160p';
    if (/^\d{3,4}$/.test(q)) return q + 'p';
    return q || 'Auto';
}

// Relays (workers.dev, the site's own /api/proxy) carry the same mirror again; keep them
// only when no direct link came back.
function framexIsRelay(source) {
    var url = String(source.url || '');
    var server = String(source.server || '');
    return /workers\.dev|\/api\/proxy/i.test(url) || /\b(worker|relay|vps)\b/i.test(server);
}

function framexHeightLabel(height) {
    if (height >= 1600) return '2160p';
    if (height >= 1000) return '1080p';
    if (height >= 700) return '720p';
    return height + 'p';
}

// Top RESOLUTION height of a playlist; 0 = valid media playlist without a master, -1 = dead.
async function framexPlaylistHeight(url) {
    try {
        // Healthy mirrors answer in well under a second; dead ones 503 or hang.
        var response = await fetch(url, { headers: FRAMEX_PLAY_HEADERS, timeoutMs: 4000 });
        if (!response.ok) return -1;
        var text = await response.text();
        if (text.replace(/^\uFEFF/, '').trimStart().indexOf('#EXTM3U') !== 0) return -1;
        var best = 0;
        var re = /RESOLUTION=(\d+)x(\d+)/gi, m;
        // Grade by width so scope films (1920x800) read as 1080p.
        while ((m = re.exec(text))) {
            var w = Number(m[1]);
            best = Math.max(best, w >= 3800 ? 2160 : w >= 1900 ? 1080 : w >= 1260 ? 720 : Number(m[2]));
        }
        return best;
    } catch (_) { return -1; }
}

function framexSubtitles(list) {
    if (!Array.isArray(list)) return [];
    var seen = {};
    var out = [];
    list.forEach(function (track) {
        var url = track && track.url;
        if (typeof url !== 'string' || !/^https?:\/\//i.test(url) || seen[url]) return;
        seen[url] = true;
        out.push({
            url: url,
            language: String(track.lang || track.language || 'und'),
            name: String(track.label || track.lang || 'Subtitle').replace(/^Subtitles\s*•\s*/i, ''),
            format: track.format || 'vtt'
        });
    });
    // English first, then the rest in the API's order.
    out.sort(function (a, b) { return (b.language === 'en') - (a.language === 'en'); });
    return out.slice(0, 40);
}

async function framexFetchJson(url, timeoutMs) {
    var response = await fetch(url, {
        headers: { 'User-Agent': FRAMEX_UA, Accept: 'application/json, text/plain, */*', 'Accept-Language': 'en-US,en;q=0.9', Referer: FRAMEX_SITE + '/', Origin: FRAMEX_SITE },
        timeoutMs: timeoutMs
    });
    if (!response.ok) throw new Error('FrameX HTTP ' + response.status);
    return response.json();
}

async function getStreams(tmdbId, mediaType, season, episode) {
    var id = String(tmdbId || '').replace(/^tmdb:/, '');
    if (!/^\d+$/.test(id)) return [];
    var isTv = mediaType === 'tv' || mediaType === 'series';
    if (!isTv && mediaType !== 'movie') return [];
    season = Number(season); episode = Number(episode);
    if (isTv && (!(season >= 1) || !(episode >= 1))) return [];

    var query = isTv
        ? 'type=tv&id=' + id + '&season=' + season + '&episode=' + episode
        : 'type=movie&id=' + id;
    var data;
    try {
        data = await framexFetchJson(FRAMEX_API + '?' + query + '&codecs=hevc', 8000);
    } catch (_) { return []; }
    if (!data || data.success !== true || !Array.isArray(data.sources)) return [];

    var seen = {};
    var sources = data.sources.filter(function (s) {
        if (!s || typeof s.url !== 'string' || !/^https?:\/\//i.test(s.url) || seen[s.url]) return false;
        seen[s.url] = true;
        return true;
    });
    // Many named mirrors answer 503 when their upstream is down, so check every playlist
    // (in parallel) and keep the ones that answer; read the real top resolution while at it.
    // Speed (2026-12): a playlist that has not answered 0.8 s after the checks start (a hung
    // mirror) is kept with the API's quality label instead of holding back the answer.
    var checkBy = Date.now() - __msStart + 800;
    var checked = await Promise.all(sources.map(async function (s) {
        var height = await __msBy(framexPlaylistHeight(s.url), checkBy, 0);
        return height < 0 ? null : { source: s, height: height };
    }));
    checked = checked.filter(Boolean);
    var direct = checked.filter(function (c) { return !framexIsRelay(c.source); });
    var relays = checked.filter(function (c) { return framexIsRelay(c.source); });
    // Direct links first; one relay as a backup route (all of them carry the same file).
    var chosen = direct.concat(relays.slice(0, direct.length ? 1 : 3));
    var subtitles = framexSubtitles(data.subtitles);
    var label = isTv ? ' · S' + season + ' E' + episode : '';
    var out = [];
    chosen.forEach(function (c) {
        var s = c.source;
        var quality = c.height > 0 ? framexHeightLabel(c.height) : framexQualityLabel(s.quality);
        var server = String(s.server || data.provider || 'Direct');
        if (framexIsRelay(s) && !/\b(worker|relay|vps)\b/i.test(server)) server += ' · Relay';
        var isHls = s.type === 'hls' || /\.m3u8(\?|$)/i.test(s.url);
        out.push({
            name: 'FrameXTV · ' + server + (quality === '2160p' ? ' · 4K' : ''),
            title: quality + label + (data.imdbId ? ' · ' + data.imdbId : ''),
            url: s.url,
            quality: quality,
            type: isHls ? 'hls' : 'mp4',
            headers: FRAMEX_PLAY_HEADERS,
            subtitles: subtitles,
            language: 'en',
            provider: 'FrameXTV'
        });
    });
    out.sort(function (a, b) { return framexRank(b.quality) - framexRank(a.quality); });
    return out;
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
