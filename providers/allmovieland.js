// AllMovieLand (HDVB / 1xcinema player)
// 2026-12 rewrite: allmovieland.you now redirects -> .one -> .art and the GET search page
// is behind a Cloudflare challenge (403 "Just a moment..."). The embedded player, however,
// is keyed by IMDb id (IndStreamPlayerConfigs.src = 'tt...') and is not challenged, so we go
// straight to <playerDomain>/play/<imdbId>. Movies use `let p3 = {...}`, series use
// `new HDVBPlayer({...})`. The player domain is discovered from a site page (via the
// unchallenged POST search) only if the known domain stops answering.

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

var cheerio = require("cheerio-without-node-native");

var TMDB_API_KEY = "439c478a771f35c05022f9feabcca01c";
var TMDB_BASE_URL = "https://api.themoviedb.org/3";
var MAIN_URL = "https://allmovieland.art";
var KNOWN_PLAYER_DOMAIN = "https://luxki440das.com";
var REQUEST_TIMEOUT_MS = 10000;
var UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Safari/537.36";
var HEADERS = {
  "User-Agent": UA,
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
  "Accept-Language": "en-US,en;q=0.5"
};

var cachedPlayerDomain = null;

function withTimeout(promise, ms) {
  return new Promise(function (resolve, reject) {
    var t = setTimeout(function () { reject(new Error("timeout")); }, ms || REQUEST_TIMEOUT_MS);
    promise.then(function (v) { clearTimeout(t); resolve(v); }, function (e) { clearTimeout(t); reject(e); });
  });
}

function fetchText(url, opts, timeoutMs) {
  return withTimeout(fetch(url, opts || { headers: HEADERS }), timeoutMs).then(function (res) {
    return res.text().then(function (text) { return { status: res.status, ok: res.ok, text: text }; });
  });
}

function getTMDBDetails(tmdbId, mediaType) {
  var type = mediaType === "tv" ? "tv" : "movie";
  var url = TMDB_BASE_URL + "/" + type + "/" + tmdbId + "?api_key=" + TMDB_API_KEY + "&append_to_response=external_ids";
  return withTimeout(fetch(url, { headers: { Accept: "application/json" } })).then(function (res) {
    if (!res.ok) throw new Error("TMDB API error: " + res.status);
    return res.json();
  }).then(function (d) {
    var date = type === "tv" ? d.first_air_date : d.release_date;
    return {
      title: type === "tv" ? d.name : d.title,
      year: date ? parseInt(date.split("-")[0], 10) : null,
      imdbId: (d.external_ids && d.external_ids.imdb_id) || d.imdb_id || null
    };
  });
}

function extractPlayerConfig(html) {
  var m = html.match(/let\s+p3\s*=\s*(\{.*\});/) || html.match(/new\s+HDVBPlayer\((\{.*\})\);/);
  if (!m) return null;
  try { return JSON.parse(m[1]); } catch (e) { return null; }
}

// Fallback: find the current player domain from a site page. The GET search is
// Cloudflare-challenged, the POST form search is not.
function discoverPlayerDomain(title) {
  return fetchText(MAIN_URL + "/index.php?do=search", {
    method: "POST",
    headers: Object.assign({}, HEADERS, {
      "Content-Type": "application/x-www-form-urlencoded",
      Referer: MAIN_URL + "/"
    }),
    body: "do=search&subaction=search&story=" + encodeURIComponent(title)
  }).then(function (r) {
    var $ = cheerio.load(r.text);
    var href = $("article.short-mid a").first().attr("href");
    if (!href) return null;
    return fetchText(href).then(function (p) {
      var m = p.text.match(/AwsIndStreamDomain\s*=\s*'([^']+)'/);
      return m ? m[1].replace(/\/$/, "") : null;
    });
  }).catch(function () { return null; });
}

function loadPlayer(domain, imdbId) {
  var playUrl = domain + "/play/" + imdbId;
  return fetchText(playUrl, { headers: Object.assign({}, HEADERS, { Referer: MAIN_URL + "/" }) })
    .then(function (r) {
      return { reachable: r.ok, config: r.ok ? extractPlayerConfig(r.text) : null, playUrl: playUrl, domain: domain };
    })
    .catch(function () { return { reachable: false, config: null, playUrl: playUrl, domain: domain }; });
}

// The player backend intermittently answers slowly/empty; retry once on failure.
function postWithKey(url, key, referer, attempt) {
  attempt = attempt || 0;
  return fetchText(url, {
    method: "POST",
    headers: Object.assign({}, HEADERS, { "X-CSRF-TOKEN": key, Referer: referer })
  }, 8000).then(function (r) {
    if ((!r.ok || !r.text || !r.text.trim()) && attempt < 1) {
      console.log("[AllMovieLand] POST " + r.status + " empty, retrying");
      return postWithKey(url, key, referer, attempt + 1);
    }
    return r;
  }, function (e) {
    if (attempt < 1) {
      console.log("[AllMovieLand] POST failed (" + e.message + "), retrying");
      return postWithKey(url, key, referer, attempt + 1);
    }
    throw e;
  });
}

function getStreams(tmdbId, mediaType, season, episode) {
  mediaType = mediaType || "movie";
  console.log("[AllMovieLand] Fetching streams for TMDB ID: " + tmdbId + ", Type: " + mediaType);
  return getTMDBDetails(tmdbId, mediaType).then(function (info) {
    console.log("[AllMovieLand] TMDB Info: \"" + info.title + "\" (" + (info.year || "N/A") + ") " + info.imdbId);
    if (!info.imdbId) return [];

    var domain = cachedPlayerDomain || KNOWN_PLAYER_DOMAIN;
    return loadPlayer(domain, info.imdbId).then(function (p) {
      if (p.reachable) return p;
      console.log("[AllMovieLand] Player domain " + domain + " unreachable, rediscovering");
      return discoverPlayerDomain(info.title).then(function (d) {
        if (!d || d === domain) return p;
        return loadPlayer(d, info.imdbId);
      });
    }).then(function (p) {
      if (!p.config || !p.config.file || !p.config.key) {
        console.log("[AllMovieLand] Title not available on player.");
        return [];
      }
      cachedPlayerDomain = p.domain;
      var cfg = p.config;
      var fileUrl = cfg.file.replace(/\\\//g, "/");
      if (!/^https?:/.test(fileUrl)) fileUrl = p.domain + fileUrl;

      return postWithKey(fileUrl, cfg.key, p.playUrl).then(function (r) {
        var list;
        try { list = JSON.parse(r.text.replace(/,\]/g, "]")); } catch (e) {
          console.log("[AllMovieLand] file list HTTP " + r.status + " unparsable: " + String(r.text).slice(0, 80));
          list = [];
        }
        if (!Array.isArray(list)) list = [];
        var items = [];
        if (mediaType === "tv") {
          var s = list.find(function (x) { return x && String(x.id) == String(season); });
          var ep = s && Array.isArray(s.folder) ? s.folder.find(function (x) { return x && String(x.episode) == String(episode); }) : null;
          if (ep && Array.isArray(ep.folder)) items = ep.folder.filter(function (x) { return x && x.file; });
        } else {
          items = list.filter(function (x) { return x && x.file; });
        }
        if (!items.length) {
          console.log("[AllMovieLand] No streams found for the requested media.");
          return [];
        }
        var label = info.title + (mediaType === "tv"
          ? " S" + String(season).padStart(2, "0") + "E" + String(episode).padStart(2, "0")
          : (info.year ? " (" + info.year + ")" : ""));

        return Promise.all(items.map(function (it) {
          var path = it.file.replace(/^~/, "");
          return postWithKey(p.domain + "/playlist/" + path + ".txt", cfg.key, p.playUrl).then(function (pr) {
            var url = (pr.text || "").trim();
            if (!/^https?:\/\//.test(url)) {
              console.log("[AllMovieLand] playlist HTTP " + pr.status + " gave no URL: " + url.slice(0, 80));
              return null;
            }
            var lang = it.title || "Unknown";
            return {
              name: "AllMovieLand | " + lang,
              title: label + "\n" + lang,
              url: url,
              quality: "Auto",
              headers: {
                Referer: p.domain + "/",
                Origin: p.domain,
                "User-Agent": UA
              },
              provider: "allmovieland"
            };
          }).catch(function (e) {
            console.error("[AllMovieLand] Failed to extract stream: " + e.message);
            return null;
          });
        })).then(function (r) { return r.filter(Boolean); });
      });
    });
  }).catch(function (e) {
    console.error("[AllMovieLand] Error: " + e.message);
    return [];
  });
}

module.exports = {
  getStreams: getStreams
};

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
