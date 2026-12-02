// LookMovie 1.0.0 (2026-12) — LookMovie's catalogue API at lmscript.xyz.
// Movies: search by title with expand=streams, pick the row whose tmdb_prefix is the TMDB id.
// Subtitles: OpenSubtitles via the Stremio OpenSubtitles v3 addon, by IMDb id (fetched in parallel).
// TV: search shows with expand=episodes, pick the row whose tmdb_id matches, then fetch the
// exact season/episode's streams (480p/720p/1080p HLS, no special headers).
// Endpoint reference: VyseTV (gitlab.com/ayman707-ux/vysetv), GPL-3.0. Written from scratch;
// only the endpoint and request shape were taken from it (the TV route is our own).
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

var LM_API = 'https://lmscript.xyz/v1';
var LM_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Safari/537.36';
var LM_HEADERS = { 'User-Agent': LM_UA, Accept: 'application/json' };
var LM_PLAY_HEADERS = { 'User-Agent': LM_UA, Referer: 'https://lookmovie2.to/' };

async function lmJson(url, timeoutMs) {
    var response = await fetch(url, { headers: LM_HEADERS, timeoutMs: timeoutMs || 12000 });
    if (!response.ok) throw new Error('LookMovie HTTP ' + response.status);
    return response.json();
}

async function lmTmdb(type, id) {
    var key = (typeof globalThis.TMDB_API_KEY === 'string' && globalThis.TMDB_API_KEY.trim()) || '439c478a771f35c05022f9feabcca01c';
    var response = await fetch('https://api.themoviedb.org/3/' + type + '/' + id + '?append_to_response=external_ids&api_key=' + encodeURIComponent(key), { timeoutMs: 4000 });
    if (!response.ok) return null;
    return response.json();
}

function lmTitles(detail) {
    var titles = [];
    [detail && (detail.title || detail.name), detail && (detail.original_title || detail.original_name)].forEach(function (t) {
        if (typeof t === 'string' && t.trim() && titles.indexOf(t.trim()) === -1) titles.push(t.trim());
    });
    return titles;
}

async function lmSearch(kind, titles, expand, matches) {
    for (var i = 0; i < titles.length; i++) {
        var url = LM_API + '/' + kind + '?filters%5Bq%5D=' + encodeURIComponent(titles[i]) + '&expand=' + expand + '&per-page=20';
        var data;
        // The search endpoint is slow (2-8 s) and now and then answers with an error. The shared
        // hedged fetch already opens a second request after 1 s, so one call with an 8 s cap.
        try { data = await lmJson(url, 8000); } catch (_) { continue; }
        var items = data && Array.isArray(data.items) ? data.items : [];
        for (var j = 0; j < items.length; j++) if (matches(items[j])) return items[j];
    }
    return null;
}

// Stremio's OpenSubtitles v3 addon: plain JSON, UTF-8 converted files. English first.
async function lmSubtitles(imdbId, season, episode) {
    if (!/^tt\d+$/.test(String(imdbId || ''))) return [];
    var path = season ? 'series/' + imdbId + ':' + season + ':' + episode : 'movie/' + imdbId;
    try {
        var response = await fetch('https://opensubtitles-v3.strem.io/subtitles/' + path + '.json', { timeoutMs: 3000 });
        if (!response.ok) return [];
        var data = await response.json();
        var list = data && Array.isArray(data.subtitles) ? data.subtitles : [];
        var seen = {};
        var out = list.filter(function (t) {
            if (!t || typeof t.url !== 'string' || !/^https?:\/\//i.test(t.url) || seen[t.url]) return false;
            seen[t.url] = true;
            return true;
        }).map(function (t) {
            return { url: t.url, language: String(t.lang || 'und'), name: 'OpenSubtitles ' + String(t.lang || '') };
        });
        out.sort(function (a, b) { return (b.language === 'eng') - (a.language === 'eng'); });
        return out.slice(0, 30);
    } catch (_) { return []; }
}

function lmQualityRank(q) {
    var m = String(q).match(/(\d{3,4})/);
    return m ? Number(m[1]) : 0;
}

function lmStreams(streams, label, subtitles) {
    if (!streams || typeof streams !== 'object') return [];
    return Object.keys(streams)
        .filter(function (q) { return typeof streams[q] === 'string' && /^https?:\/\//i.test(streams[q]); })
        .sort(function (a, b) { return lmQualityRank(b) - lmQualityRank(a); })
        .map(function (q) {
            var url = streams[q];
            return {
                name: 'LookMovie · ' + q,
                title: label,
                url: url,
                quality: /^\d+$/.test(q) ? q + 'p' : q,
                type: /\.m3u8(\?|$)/i.test(url) ? 'hls' : 'mp4',
                headers: LM_PLAY_HEADERS,
                subtitles: subtitles || [],
                language: 'en',
                provider: 'LookMovie'
            };
        });
}

async function getStreams(tmdbId, mediaType, season, episode) {
    var id = String(tmdbId || '').replace(/^tmdb:/, '');
    if (!/^\d+$/.test(id)) return [];
    var isTv = mediaType === 'tv' || mediaType === 'series';
    if (!isTv && mediaType !== 'movie') return [];
    season = Number(season); episode = Number(episode);
    if (isTv && (!(season >= 1) || !(episode >= 1))) return [];
    try {
        var detail = await lmTmdb(isTv ? 'tv' : 'movie', id);
        var titles = lmTitles(detail);
        if (!titles.length) return [];
        var imdbId = detail.imdb_id || (detail.external_ids && detail.external_ids.imdb_id);
        var subtitlesPromise = lmSubtitles(imdbId, isTv ? season : 0, isTv ? episode : 0);
        if (!isTv) {
            var movie = await lmSearch('movies', titles, 'streams', function (item) {
                return String(item.tmdb_prefix) === id || String(item.tmdb_id) === id;
            });
            if (!movie) return [];
            // Subtitles are attached only if they are ready (at most 0.3 s more).
            return lmStreams(movie.streams, movie.title + (movie.year ? ' (' + movie.year + ')' : ''), await __msBy(subtitlesPromise, Date.now() - __msStart + 300, []));
        }
        var show = await lmSearch('shows', titles, 'episodes', function (item) {
            return String(item.tmdb_id) === id || String(item.tmdb_prefix) === id;
        });
        if (!show || !Array.isArray(show.episodes)) return [];
        var ep = show.episodes.filter(function (e) { return Number(e.season) === season && Number(e.episode) === episode; })[0];
        if (!ep || !ep.id) return [];
        var row = await lmJson(LM_API + '/episodes?id=' + encodeURIComponent(ep.id) + '&expand=streams', 5000);
        if (!row || Number(row.id) !== Number(ep.id) || Number(row.season) !== season || Number(row.episode) !== episode) return [];
        var label = show.title + ' · S' + season + ' E' + episode + (row.title ? ' · ' + row.title : '');
        return lmStreams(row.streams, label, await __msBy(subtitlesPromise, Date.now() - __msStart + 300, []));
    } catch (_) {
        return [];
    }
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
