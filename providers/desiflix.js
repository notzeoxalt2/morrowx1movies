// DesiFlix 2.0.0 (2026-12) — rewrite of the old obfuscated build that kept failing in the Morrow
// runtime. Source: the DesiFlix Stremio addon (manifest.desitvhub.eu.org): Indian movies, web
// series and Hollywood titles with Hindi dubs, as direct MKV/MP4 files on its own CDN.
// Flow: TMDB -> IMDb id (cached) -> /stream/<movie|series>/<imdb>[:s:e].json, falling back to the
// TMDB id when the IMDb id has no entry. One JSON call, no page scraping.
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
var DESIFLIX_BASE = "https://manifest.desitvhub.eu.org";
var DESIFLIX_TMDB_KEY = "439c478a771f35c05022f9feabcca01c";
var DESIFLIX_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
var DESIFLIX_TIMEOUT_MS = 4000;
var DESIFLIX_CHECK_MS = 1000;
var DESIFLIX_IDS = {};

function dfFetch(url, options, ms) {
  var timer;
  var limit = new Promise(function (_, reject) {
    timer = setTimeout(function () { reject(new Error("timeout")); }, ms || DESIFLIX_TIMEOUT_MS);
  });
  return Promise.race([fetch(url, Object.assign({ timeoutMs: ms || DESIFLIX_TIMEOUT_MS }, options || {})), limit])
    .finally(function () { clearTimeout(timer); });
}

function dfJson(url) {
  return dfFetch(url, { headers: { "User-Agent": DESIFLIX_UA, Accept: "application/json" } })
    .then(function (res) { return res && res.ok ? res.json() : null; })
    .catch(function () { return null; });
}

function dfImdbId(tmdbId, isTv) {
  var key = (isTv ? "tv:" : "movie:") + tmdbId;
  if (DESIFLIX_IDS[key] !== undefined) return Promise.resolve(DESIFLIX_IDS[key]);
  if (/^tt\d+$/.test(String(tmdbId))) return Promise.resolve(String(tmdbId));
  var url = "https://api.themoviedb.org/3/" + (isTv ? "tv" : "movie") + "/" + encodeURIComponent(tmdbId) +
    "?api_key=" + DESIFLIX_TMDB_KEY + "&append_to_response=external_ids";
  return dfJson(url).then(function (data) {
    var id = data && (data.imdb_id || (data.external_ids && data.external_ids.imdb_id)) || null;
    if (id) DESIFLIX_IDS[key] = id;
    return id;
  });
}

function dfStreamsUrl(id, isTv, season, episode) {
  return isTv
    ? DESIFLIX_BASE + "/stream/series/" + id + ":" + (season || 1) + ":" + (episode || 1) + ".json"
    : DESIFLIX_BASE + "/stream/movie/" + id + ".json";
}

function dfQuality(text) {
  var t = String(text || "").toLowerCase();
  if (/2160p|\b4k\b|\buhd\b/.test(t)) return "2160p";
  if (/1080p|\bfhd\b/.test(t)) return "1080p";
  if (/720p/.test(t)) return "720p";
  if (/480p/.test(t)) return "480p";
  if (/360p/.test(t)) return "360p";
  return "";
}

function dfAudio(text) {
  var m = String(text || "").match(/audio:\s*([^\n]+)/i);
  if (m) return m[1].trim();
  var t = String(text || "").toLowerCase();
  if (/multi/.test(t)) return "Multi-Audio";
  if (/dual/.test(t)) return "Dual-Audio";
  if (/\bhin(di)?\b/.test(t)) return "Hindi";
  return "";
}

function dfLanguage(audio) {
  var a = String(audio || "").toLowerCase();
  if (/hindi|\bhin\b/.test(a)) return "hi";
  if (/tamil/.test(a)) return "ta";
  if (/telugu/.test(a)) return "te";
  if (/malayalam/.test(a)) return "ml";
  if (/kannada/.test(a)) return "kn";
  if (/bengali|bangla/.test(a)) return "bn";
  if (/english/.test(a)) return "en";
  return "";
}

// "ok" if the file answers a 2-byte ranged GET with a non-HTML body, "dead" on a definite refusal,
// "unknown" if it doesn't answer within DESIFLIX_CHECK_MS (kept; the host is sometimes slow to start).
function dfCheck(url, headers) {
  return dfFetch(url, { headers: Object.assign({}, headers, { Range: "bytes=0-1" }) }, DESIFLIX_CHECK_MS)
    .then(function (res) {
      if (!res || !res.status) return "unknown";
      if (res.status === 404 || res.status === 410 || res.status === 403 || res.status >= 500) return "dead";
      var ct = String(res.headers && res.headers.get && res.headers.get("content-type") || "").toLowerCase();
      if ((res.status === 200 || res.status === 206) && !/text\/|json|html/.test(ct)) return "ok";
      return "dead";
    })
    .catch(function () { return "unknown"; });
}

async function getStreams(tmdbId, mediaType, season, episode) {
  try {
    var isTv = mediaType === "tv" || mediaType === "series";
    if (!tmdbId) return [];
    var imdb = await dfImdbId(tmdbId, isTv);
    var data = imdb ? await dfJson(dfStreamsUrl(imdb, isTv, season, episode)) : null;
    if (!data || !Array.isArray(data.streams) || !data.streams.length) {
      data = await dfJson(dfStreamsUrl(tmdbId, isTv, season, episode));
    }
    var list = data && Array.isArray(data.streams) ? data.streams : [];
    var headers = { "User-Agent": DESIFLIX_UA };
    var seen = {};
    var out = [];
    list.forEach(function (s) {
      var url = s && (s.url || s.externalUrl);
      if (!url || seen[url] || !/^https?:\/\//i.test(url)) return;
      seen[url] = true;
      var title = String(s.title || s.description || "");
      var fileName = "";
      try { fileName = decodeURIComponent(url.split("?")[0].split("/").pop() || ""); } catch (e) { fileName = ""; }
      var quality = dfQuality(title) || dfQuality(fileName);
      var audio = dfAudio(title) || dfAudio(fileName);
      var size = (title.match(/(\d+(?:\.\d+)?\s*[GM]B)/i) || [])[1] || "";
      var server = (title.match(/server\s*\d+/i) || [])[0] || "";
      var tags = [quality || "Auto", audio, server].filter(Boolean).join(" | ");
      out.push({
        name: "DesiFlix | " + tags,
        title: (fileName || title.replace(/\n/g, " ")) + (size ? "\n💾 " + size : "") + (audio ? " | 🎧 " + audio : ""),
        url: url,
        quality: quality,
        language: dfLanguage(audio),
        size: size,
        headers: headers
      });
    });
    // Check every file at once; drop definite failures, keep slow-to-answer ones.
    var verdicts = await Promise.all(out.map(function (st) { return dfCheck(st.url, headers); }));
    return out.filter(function (st, i) { return verdicts[i] !== "dead"; });
  } catch (e) {
    console.error("[DesiFlix] " + (e && e.message || e));
    return [];
  }
}

module.exports = { getStreams: getStreams };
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
