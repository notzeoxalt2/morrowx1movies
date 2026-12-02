'use strict';

// Einthusan via the asaddon Stremio addon (einthusan.asaddon.com).
// 2026-12: the addon now returns signed CDN URLs under "/d/etv/content/...".
// The old provider rebuilt "cdn1.einthusan.io/etv/content/D<id>.mp4" (no "/d/")
// and "cdn2 .../B<id>.mp4", both of which now 404, so we use the addon URL as-is.
// einthusan.tv itself (premium login) no longer resolves, so that path was dropped.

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

var EINTHUSAN_BASE = "https://einthusan.asaddon.com";
var TMDB_API_KEY = "439c478a771f35c05022f9feabcca01c";
var PROVIDER_NAME = "Einthusan";
var REQUEST_TIMEOUT_MS = 10000;

var LANGUAGES = {
  langHindi: { path: "hindi", label: "Hindi 🇮🇳" },
  langTamil: { path: "tamil", label: "Tamil" },
  langTelugu: { path: "telugu", label: "Telugu" },
  langMalayalam: { path: "malayalam", label: "Malayalam" },
  langKannada: { path: "kannada", label: "Kannada" },
  langBengali: { path: "bengali", label: "Bengali 🇧🇩" }
};
var LANGUAGE_ORDER = ["hindi", "tamil", "telugu", "malayalam", "kannada", "bengali"];

var DEFAULT_HEADERS = {
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
  Accept: "application/json,text/plain,*/*",
  "Accept-Language": "en-US,en;q=0.9"
};
var STREAM_HEADERS = {
  "User-Agent": DEFAULT_HEADERS["User-Agent"],
  Referer: "https://einthusan.tv/"
};

function onSettings() {
  return Promise.resolve([
    { type: "header", label: "Language Preferences" },
    { type: "toggle", key: "langHindi", label: "Enable Hindi 🇮🇳", defaultValue: true },
    { type: "toggle", key: "langTamil", label: "Enable Tamil 🇮🇳", defaultValue: true },
    { type: "toggle", key: "langTelugu", label: "Enable Telugu 🇮🇳", defaultValue: true },
    { type: "toggle", key: "langMalayalam", label: "Enable Malayalam 🇮🇳", defaultValue: true },
    { type: "toggle", key: "langKannada", label: "Enable Kannada 🇮🇳", defaultValue: true },
    { type: "toggle", key: "langBengali", label: "Enable Bengali 🇧🇩", defaultValue: true }
  ]);
}

function withTimeout(promise, ms) {
  return new Promise(function (resolve, reject) {
    var t = setTimeout(function () { reject(new Error("timeout")); }, ms);
    promise.then(function (v) { clearTimeout(t); resolve(v); }, function (e) { clearTimeout(t); reject(e); });
  });
}

function fetchJson(url) {
  return withTimeout(fetch(url, { headers: DEFAULT_HEADERS }), REQUEST_TIMEOUT_MS)
    .then(function (res) { return res.ok ? res.json() : null; })
    .catch(function () { return null; });
}

var pad2 = function (n) { return String(parseInt(n == null ? 0 : n, 10) || 0).padStart(2, "0"); };

function isProxyUrl(u) {
  u = String(u || "");
  return u.indexOf("workers.dev") !== -1 || /[?&]url=/.test(u);
}

function resolveProxyUrl(url) {
  return withTimeout(fetch(url, { redirect: "follow", headers: DEFAULT_HEADERS }), REQUEST_TIMEOUT_MS)
    .then(function (res) {
      var finalUrl = res.url || url;
      if ([".m3u8", ".mp4", ".mkv"].some(function (x) { return finalUrl.indexOf(x) !== -1; })) return finalUrl;
      var ct = (res.headers.get("content-type") || "");
      if (ct.indexOf("text/plain") !== -1) return res.text().then(function (t) { return t.trim(); });
      if (ct.indexOf("application/json") !== -1) {
        return res.json().then(function (j) { return j && (j.url || j.stream || j.src) || null; });
      }
      return finalUrl;
    })
    .catch(function () { return null; });
}

function parseQuality(title) {
  var m = String(title || "").match(/(2160p|1440p|1080p|720p|480p|360p|4k)/i);
  if (!m) return "1080p";
  return m[1].toLowerCase() === "4k" ? "2160p" : m[1].toLowerCase();
}

function parseSize(title) {
  var m = String(title || "").match(/([\d.]+\s*(?:GB|MB))/i);
  return m ? m[1] : null;
}

function getStreams(tmdbId, mediaType, season, episode) {
  var isTv = mediaType === "tv" || mediaType === "series";
  var settings = globalThis.SCRAPER_SETTINGS || {};
  var langs = Object.keys(LANGUAGES)
    .filter(function (k) { return settings[k] !== false; })
    .map(function (k) { return LANGUAGES[k]; });

  var tmdbUrl = "https://api.themoviedb.org/3/" + (isTv ? "tv" : "movie") + "/" + tmdbId +
    "?api_key=" + TMDB_API_KEY + "&append_to_response=external_ids";

  return fetchJson(tmdbUrl).then(function (meta) {
    if (!meta) return [];
    var imdbId = (meta.external_ids && meta.external_ids.imdb_id) || meta.imdb_id;
    if (!imdbId) return [];
    var title = meta.title || meta.name || "Movie";
    var date = meta.release_date || meta.first_air_date || "";
    var yearPart = date ? " - (" + date.substring(0, 4) + ")" : "";
    var epPart = isTv ? " S" + pad2(season || 1) + "E" + pad2(episode || 1) : "";
    var suffix = isTv ? "/stream/series/" + imdbId + ":" + (season || 1) + ":" + (episode || 1) + ".json"
      : "/stream/movie/" + imdbId + ".json";

    return Promise.all(langs.map(function (lang) {
      return fetchJson(EINTHUSAN_BASE + "/" + lang.path + suffix).then(function (data) {
        var list = data && Array.isArray(data.streams) ? data.streams : [];
        return Promise.all(list.map(function (s) {
          if (!s || typeof s.url !== "string" || !/^https/.test(s.url) || s.externalUrl || s.url.indexOf("github.com") !== -1) {
            return null;
          }
          var urlP = isProxyUrl(s.url) ? resolveProxyUrl(s.url) : Promise.resolve(s.url);
          return urlP.then(function (url) {
            if (!url) return null;
            var quality = parseQuality(s.title);
            var size = parseSize(s.title);
            var desc = "🎦 " + title + epPart + yearPart + "\n⚡ " + quality + " | 🗣️ " + lang.label +
              "\n🎞️ MP4" + (size ? " | 💾 " + size : "");
            return {
              name: PROVIDER_NAME + " | " + quality + " | " + lang.label,
              title: desc,
              size: size || undefined,
              description: desc,
              url: url,
              quality: quality,
              headers: STREAM_HEADERS,
              langKey: lang.path,
              behaviorHints: s.behaviorHints || {}
            };
          });
        }));
      });
    })).then(function (groups) {
      var out = [];
      var seen = {};
      groups.forEach(function (g) {
        g.forEach(function (s) {
          if (s && !seen[s.url]) { seen[s.url] = true; out.push(s); }
        });
      });
      return out.sort(function (a, b) {
        return LANGUAGE_ORDER.indexOf(a.langKey) - LANGUAGE_ORDER.indexOf(b.langKey);
      });
    });
  }).catch(function (e) {
    console.error("[Einthusan] failure:", e && e.message);
    return [];
  });
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { getStreams: getStreams, onSettings: onSettings };
} else {
  global.getStreams = getStreams;
  global.onSettings = onSettings;
}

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
