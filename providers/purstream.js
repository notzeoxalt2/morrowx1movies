// Purstream — readable build (deobfuscated 2026-12).
// 2026-12: stream URLs embed the TMDB id (/movies/<tmdb>-xxx, /tv/<tmdb>-xxx/Sxx/Exx);
// results whose id/type don't match the request are dropped. A movie search could
// match an unrelated series and return hundreds of its episode URLs as "the movie".
// --- Morrow: hedged fetch (shared snippet, keep identical across providers) ---
// The app runs ~50 providers at once, so extra connections congest the user's line.
// Only TMDB is hedged: a second attempt goes to api.tmdb.org if the first has not answered
// within 2.5 s; TMDB answers are cached per URL. Any other GET/HEAD is sent once, and retried
// once only when the connection failed outright within 1.5 s (refused/reset, not a timeout).
// Media, segment and link-check requests are never duplicated.
var fetch = (function (base) {
  if (typeof base !== "function" || base.__morrowHedged) return base;
  var HEDGE_MS = 2500;
  var TMDB_RE = /^https:\/\/api\.themoviedb\.org\//i;
  var tmdbCache = {};
  function once(url, options) {
    var t0 = Date.now();
    var p;
    try { p = Promise.resolve(base(url, options)); } catch (e) { p = Promise.reject(e); }
    return p.then(function (res) {
      var quickFail = res && !res.status && Date.now() - t0 < 1500 && !/time/i.test(String(res.statusText || ""));
      return quickFail ? Promise.resolve(base(url, options)).catch(function () { return res; }) : res;
    }, function (err) {
      if (Date.now() - t0 < 1500) return base(url, options);
      throw err;
    });
  }
  var hedged = function (url, options) {
    var method = String((options && options.method) || "GET").toUpperCase();
    if ((method !== "GET" && method !== "HEAD") || (options && (options.body || options.noHedge))) return base(url, options);
    var u = String(url);
    if (!(TMDB_RE.test(u) && method === "GET")) return once(url, options);
    var hit = tmdbCache[u];
    if (hit && Date.now() - hit.at < 30 * 60 * 1000) return Promise.resolve(typeof hit.res.clone === "function" ? hit.res.clone() : hit.res);
    options = Object.assign({}, options || {});
    options.timeoutMs = Math.min(Number(options.timeoutMs) || 6000, 6000);
    var alt = u.replace(TMDB_RE, "https://api.tmdb.org/");
    return new Promise(function (resolve, reject) {
      var started = 0, settled = 0, done = false, answer = null, lastErr = null, timer = null;
      function win(res) {
        done = true;
        clearTimeout(timer);
        // Stream-bodied responses can be read once: keep a clone for later readers.
        if (res.status === 200) tmdbCache[u] = { at: Date.now(), res: typeof res.clone === "function" ? res.clone() : res };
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
        if (res && (!answer || (!answer.status && res.status))) answer = res;
        if (!res) lastErr = err;
        if (started < 2) {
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

var DOMAINS_URL = "https://raw.githubusercontent.com/wooodyhood/nuvio-repo/main/domains.json";
var PURSTREAM_FALLBACK = "club";
var PURSTREAM_API = "https://api.purstream." + PURSTREAM_FALLBACK + "/api/v1";
var PURSTREAM_REFERER = "https://purstream." + PURSTREAM_FALLBACK + "/";
var PURSTREAM_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";
var TMDB_KEY = "f3d757824f08ea2cff45eb8f47ca3a1e";
var _cachedEndpoint = null;
function getTmdbDetails(_0x2f23a7, _0x21f96b) {
  var _0x2f14da = "https://api.themoviedb.org/3/" + (_0x21f96b === "tv" ? "tv" : "movie") + "/" + _0x2f23a7 + "?api_key=" + TMDB_KEY + "&language=en-US";
  return fetch(_0x2f14da).then(function (_0x4c9287) {
    return _0x4c9287.json();
  }).then(function (_0x273189) {
    var _0x2c562c = _0x273189.release_date || _0x273189.first_air_date || "";
    return {
      enName: _0x273189.title || _0x273189.name || "Purstream",
      year: _0x2c562c ? _0x2c562c.split("-")[0] : "",
      duration: _0x21f96b === "movie" && _0x273189.runtime ? _0x273189.runtime + " min" : _0x21f96b === "tv" && _0x273189.episode_run_time && _0x273189.episode_run_time.length > 0 ? _0x273189.episode_run_time[0] + " min" : ""
    };
  }).catch(function () {
    return {
      enName: "Purstream",
      year: "",
      duration: ""
    };
  });
}
function getEpisodeInfo(_0x525c63, _0x3fa140, _0x45d76b) {
  if (!_0x525c63 || !_0x3fa140 || !_0x45d76b) {
    return Promise.resolve(null);
  }
  var _0x31e309 = "https://api.themoviedb.org/3/tv/" + _0x525c63 + "/season/" + _0x3fa140 + "/episode/" + _0x45d76b + "?api_key=" + TMDB_KEY + "&language=en-US";
  return fetch(_0x31e309).then(function (_0x4507ae) {
    return _0x4507ae.json();
  }).then(function (_0x4fc03a) {
    return {
      name: _0x4fc03a.name || null,
      duration: _0x4fc03a.runtime ? _0x4fc03a.runtime + " min" : null
    };
  }).catch(function () {
    return null;
  });
}
function buildPurstreamTitle(_0x24c2f6, _0x310b87, _0x2a3025, _0x3c8c25, _0x159a42, _0x480a76, _0x3e322a, _0x45fd1d) {
  var _0x33741f = _0x310b87.toLowerCase().replace(/p/g, "") + "p";
  var _0x201113 = "🔥";
  var _0x31c5b6 = "VF";
  var _0x4ca89f = "🇫🇷";
  var _0x13dd2c = (String(_0x45fd1d) + " " + String(_0x2a3025)).toUpperCase();
  if (_0x13dd2c.indexOf("MULTI") !== -1 || _0x13dd2c.indexOf("DUAL") !== -1) {
    _0x31c5b6 = "Dual-Audio";
    _0x4ca89f = "🇺🇸 • 🇫🇷";
  } else if (_0x13dd2c.indexOf("VOST") !== -1) {
    _0x31c5b6 = "VOSTFR";
    _0x4ca89f = "🇺🇸 • 🇫🇷";
  }
  var _0x4b9c9f = "🎬 ";
  if (_0x159a42 && _0x480a76) {
    _0x4b9c9f += "S" + _0x159a42 + " E" + _0x480a76 + (_0x3e322a && _0x3e322a.name ? " - " + _0x3e322a.name : "") + " | " + _0x24c2f6.enName;
  } else {
    _0x4b9c9f += _0x24c2f6.enName + (_0x24c2f6.year ? " - " + _0x24c2f6.year : "");
  }
  var _0x555470 = _0x201113 + " " + _0x33741f + " | 🔊 " + _0x31c5b6 + " | 🗣️ " + _0x4ca89f;
  var _0x176d23 = (_0x3c8c25 || "M3U8").toUpperCase();
  var _0x41647d = "H.264";
  if (_0x13dd2c.indexOf("HEVC") !== -1 || _0x13dd2c.indexOf("X265") !== -1 || _0x13dd2c.indexOf("H265") !== -1) {
    _0x41647d = "H.265";
  }
  var _0x3109f5 = _0x3e322a && _0x3e322a.duration ? _0x3e322a.duration : _0x24c2f6.duration;
  var _0x446916 = _0x3109f5 ? " | " + _0x3109f5 : "";
  var _0x2ba5be = "🎯 " + _0x176d23 + " • " + _0x41647d + " | 🎧 AAC" + _0x446916;
  return _0x4b9c9f + "\n" + _0x555470 + "\n" + _0x2ba5be;
}
function detectPurstreamDomain() {
  if (_cachedEndpoint) {
    return Promise.resolve(_cachedEndpoint);
  }
  return fetch(DOMAINS_URL).then(function (_0x4b1733) {
    if (!_0x4b1733.ok) {
      throw new Error();
    }
    return _0x4b1733.json();
  }).then(function (_0x464d75) {
    var _0x18f47a = _0x464d75.purstream || PURSTREAM_FALLBACK;
    _cachedEndpoint = {
      api: "https://api.purstream." + _0x18f47a + "/api/v1",
      referer: "https://purstream." + _0x18f47a + "/"
    };
    return _cachedEndpoint;
  }).catch(function () {
    return {
      api: "https://api.purstream." + PURSTREAM_FALLBACK + "/api/v1",
      referer: "https://purstream." + PURSTREAM_FALLBACK + "/"
    };
  });
}
function applyPurstreamDomain(_0x5d8c19) {
  PURSTREAM_API = _0x5d8c19.api;
  PURSTREAM_REFERER = _0x5d8c19.referer;
}
function cleanTitle(_0xfec9ff) {
  if (!_0xfec9ff) {
    return "";
  }
  return _0xfec9ff.toLowerCase().replace(/[àáâãäå]/g, "a").replace(/[èéêë]/g, "e").replace(/[ìíîï]/g, "i").replace(/[òóôõö]/g, "o").replace(/[ùúûü]/g, "u").replace(/[^a-z0-9\s]/g, "").replace(/\s+/g, " ").trim();
}
function extractYear(_0x43b6be) {
  if (!_0x43b6be) {
    return null;
  }
  var _0x3d72f1 = String(_0x43b6be).match(/(\d{4})/);
  if (_0x3d72f1) {
    return parseInt(_0x3d72f1[1], 10);
  } else {
    return null;
  }
}
function getTmdbSearchMeta(_0x4db8fc, _0x5cb50d) {
  var _0x184968 = _0x5cb50d === "tv" ? "tv" : "movie";
  var _0x331138 = "https://api.themoviedb.org/3/" + _0x184968 + "/" + _0x4db8fc + "?language=fr-FR&api_key=" + TMDB_KEY;
  return fetch(_0x331138).then(function (_0x4d2459) {
    return _0x4d2459.json();
  }).then(function (_0x45e527) {
    return {
      fr: _0x45e527.title || _0x45e527.name,
      orig: _0x45e527.original_title || _0x45e527.original_name,
      year: extractYear(_0x45e527.release_date || _0x45e527.first_air_date)
    };
  });
}
function findPurstreamIdByTitle(_0x280b47, _0x29fc0e, _0x4d2ef) {
  var _0x31b960 = encodeURIComponent(_0x280b47);
  return fetch(PURSTREAM_API + "/search-bar/search/" + _0x31b960, {
    headers: {
      "User-Agent": PURSTREAM_UA,
      Referer: PURSTREAM_REFERER
    }
  }).then(function (_0x2812dc) {
    return _0x2812dc.json();
  }).then(function (_0x53e343) {
    var _0x21b847 = _0x53e343.data.items.movies && _0x53e343.data.items.movies.items ? _0x53e343.data.items.movies.items : [];
    if (_0x21b847.length === 0) {
      throw new Error();
    }
    var _0x998c7 = cleanTitle(_0x280b47);
    var _0x2a29b2 = _0x21b847.find(function (_0x1715a5) {
      var _0x1d013f = extractYear(_0x1715a5.release_date);
      return cleanTitle(_0x1715a5.title) === _0x998c7 && (Math.abs(_0x4d2ef - _0x1d013f) <= 1 || !_0x4d2ef);
    }) || _0x21b847[0];
    return _0x2a29b2.id;
  });
}
function fetchMovieSources(_0x49430b) {
  return fetch(PURSTREAM_API + "/media/" + _0x49430b + "/sheet", {
    headers: {
      "User-Agent": PURSTREAM_UA,
      Referer: PURSTREAM_REFERER
    }
  }).then(function (_0x46650d) {
    return _0x46650d.json();
  }).then(function (_0x245ec2) {
    return _0x245ec2.data.items.urls || [];
  });
}
function fetchEpisodeSources(_0x259bef, _0x1b9d37, _0x2dd536) {
  return fetch(PURSTREAM_API + "/stream/" + _0x259bef + "/episode?season=" + (_0x1b9d37 || 1) + "&episode=" + (_0x2dd536 || 1), {
    headers: {
      "User-Agent": PURSTREAM_UA,
      Referer: PURSTREAM_REFERER
    }
  }).then(function (_0x4b363d) {
    return _0x4b363d.json();
  }).then(function (_0x57ed4f) {
    return _0x57ed4f.data.items.sources || [];
  });
}
function parseLang(_0x1b1bbc) {
  var _0x58076f = (_0x1b1bbc || "").toUpperCase();
  if (_0x58076f.indexOf("VOSTFR") !== -1) {
    return "VOSTFR";
  }
  if (_0x58076f.indexOf("VF") !== -1) {
    return "VF";
  }
  return "Dual-Audio";
}
function parseQuality(_0x11d4c6) {
  var _0x364254 = (_0x11d4c6 || "").toUpperCase();
  if (_0x364254.indexOf("4K") !== -1) {
    return "4K";
  }
  if (_0x364254.indexOf("1080") !== -1) {
    return "1080p";
  }
  if (_0x364254.indexOf("720") !== -1) {
    return "720p";
  }
  return "HD";
}
function matchesTmdb(url, tmdbId, kind) {
  var m = String(url || "").match(/\/(movies|tv)\/(\d+)-/i);
  if (!m) return true; // unknown layout: keep (old behaviour)
  return m[1].toLowerCase() === (kind === "tv" ? "tv" : "movies") && String(m[2]) === String(tmdbId);
}
function normalizeMovieSources(_0x29ba99, _0x22ed47) {
  return _0x29ba99.filter(function (_0x4fc8fa) {
    return _0x4fc8fa.url && (_0x4fc8fa.url.match(/\.m3u8/i) || _0x4fc8fa.url.match(/\.mp4/i));
  }).map(function (_0x1e197e) {
    var _0x56fac8 = parseQuality(_0x1e197e.name);
    var _0x168dce = _0x1e197e.url.match(/\.mp4/i) ? "mp4" : "m3u8";
    var _0x53c8d3 = parseLang(_0x1e197e.name);
    var _0x217d9a = buildPurstreamTitle(_0x22ed47, _0x56fac8, _0x53c8d3, _0x168dce, null, null, null, _0x1e197e.name);
    return {
      name: "Purstream | " + _0x56fac8.toLowerCase() + " | " + _0x53c8d3,
      title: _0x217d9a,
      size: _0x217d9a,
      description: _0x217d9a,
      url: _0x1e197e.url,
      quality: "",
      language: "",
      format: _0x168dce,
      headers: {
        "User-Agent": PURSTREAM_UA,
        Referer: PURSTREAM_REFERER
      }
    };
  });
}
function normalizeEpisodeSources(_0x3ffa77, _0x296e79, _0x46ea42, _0x42f2bb, _0x38e282) {
  return _0x3ffa77.map(function (_0x533f4c) {
    var _0xcb09c0 = parseQuality(_0x533f4c.source_name);
    var _0x40dc85 = _0x533f4c.format || "m3u8";
    var _0xa6c753 = parseLang(_0x533f4c.source_name);
    var _0x2f09cb = buildPurstreamTitle(_0x296e79, _0xcb09c0, _0xa6c753, _0x40dc85, _0x46ea42, _0x42f2bb, _0x38e282, _0x533f4c.source_name);
    return {
      name: "Purstream | " + _0xcb09c0.toLowerCase() + " | " + _0xa6c753,
      title: _0x2f09cb,
      size: _0x2f09cb,
      description: _0x2f09cb,
      url: _0x533f4c.stream_url,
      quality: "",
      language: "",
      format: _0x40dc85,
      headers: {
        "User-Agent": PURSTREAM_UA,
        Referer: PURSTREAM_REFERER
      }
    };
  });
}
function getStreams(_0x4baaaa, _0x126066, _0x539bb1, _0x523727) {
  return Promise.all([getTmdbDetails(_0x4baaaa, _0x126066), _0x126066 === "tv" ? getEpisodeInfo(_0x4baaaa, _0x539bb1, _0x523727) : Promise.resolve(null), detectPurstreamDomain(), getTmdbSearchMeta(_0x4baaaa, _0x126066)]).then(function (_0x765f04) {
    var _0x558699 = _0x765f04[0];
    var _0x3f90af = _0x765f04[1];
    var _0x455d6e = _0x765f04[2];
    var _0x400448 = _0x765f04[3];
    applyPurstreamDomain(_0x455d6e);
    return findPurstreamIdByTitle(_0x400448.fr, _0x126066, _0x400448.year).catch(function () {
      return findPurstreamIdByTitle(_0x400448.orig, _0x126066, _0x400448.year);
    }).then(function (_0x2cac7b) {
      if (_0x126066 === "tv") {
        return fetchEpisodeSources(_0x2cac7b, _0x539bb1, _0x523727).then(function (_0x5cea48) {
          _0x5cea48 = _0x5cea48.filter(function (src) { return matchesTmdb(src.stream_url, _0x4baaaa, "tv"); });
          return normalizeEpisodeSources(_0x5cea48, _0x558699, _0x539bb1, _0x523727, _0x3f90af);
        });
      } else {
        return fetchMovieSources(_0x2cac7b).then(function (_0x5023fe) {
          _0x5023fe = _0x5023fe.filter(function (src) { return matchesTmdb(src.url, _0x4baaaa, "movie") && !/\/S\d+\/E\d+\//i.test(String(src.url || "")); });
          // A movie "sheet" with dozens of entries is a mismatched series (seen: 96 for Saiyaara).
          if (_0x5023fe.length > 8) {
            return [];
          }
          return normalizeMovieSources(_0x5023fe, _0x558699);
        });
      }
    });
  }).catch(function () {
    return [];
  });
}
if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    getStreams: getStreams
  };
} else {
  global.getStreams = getStreams;
}
// --- Morrow: quality labels (shared snippet, keep identical across providers) ---
// Every stream gets a real quality: HLS streams without one are read from the master playlist's
// highest RESOLUTION (width counts too: 1920x800 is 1080p), files from their name. A server that
// (same name and language) keeps its 480p/360p copies after its better ones; the list is sorted best quality first.
// At most 3 master playlists are read per request (extra requests slow everything down under load).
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
      if (isHls(st) && probes < 3) {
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
      // Lower-quality copies are kept (listed after the better ones): they are fallbacks that play.
      var kept = list.slice();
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

// --- Morrow: muxed variant (2026-12) ---
// This CDN's master playlist lists separate audio renditions whose ".aac" segments are really
// MPEG-TS; strict players (ffmpeg's extension check, older Morrow desktop builds) refuse them.
// Its video variant already carries every audio track muxed in, so list that playlist instead
// and pass the master's WebVTT subtitle renditions on as subtitles.
(function () {
  if (typeof module === "undefined" || !module.exports || typeof module.exports.getStreams !== "function") return;
  var inner = module.exports.getStreams;
  function attr(line, name) { var m = line.match(new RegExp(name + '="([^"]*)"')); return m ? m[1] : ""; }
  async function rewrite(stream) {
    if (!stream || !/\.m3u8(\?|$)/i.test(String(stream.url || ""))) return stream;
    try {
      var res = await fetch(stream.url, { headers: stream.headers || {}, timeoutMs: 2500 });
      if (!res.ok) return stream;
      var base = res.url || stream.url, text = String(await res.text());
      if (!/#EXT-X-MEDIA:TYPE=AUDIO[^\n]*URI=/.test(text)) return stream;
      var lines = text.split(/\r?\n/), best = null, subs = [];
      for (var i = 0; i < lines.length; i++) {
        var l = lines[i].trim();
        if (/^#EXT-X-MEDIA:TYPE=SUBTITLES/.test(l) && attr(l, "URI")) {
          subs.push({ url: new URL(attr(l, "URI"), base).toString(), language: attr(l, "LANGUAGE") || "und", name: attr(l, "NAME") || attr(l, "LANGUAGE") || "Subtitle" });
        } else if (/^#EXT-X-STREAM-INF/.test(l)) {
          var bw = Number((l.match(/BANDWIDTH=(\d+)/) || [])[1]) || 0;
          for (var j = i + 1; j < lines.length; j++) {
            var u = lines[j].trim();
            if (u && u.charAt(0) !== "#") { if (!best || bw > best.bw) best = { bw: bw, url: new URL(u, base).toString() }; break; }
          }
        }
      }
      if (!best) return stream;
      stream.url = best.url;
      if (subs.length) stream.subtitles = (Array.isArray(stream.subtitles) ? stream.subtitles : []).concat(subs);
    } catch (e) {}
    return stream;
  }
  module.exports.getStreams = async function () {
    var list = await inner.apply(this, arguments);
    if (!Array.isArray(list) || !list.length) return Array.isArray(list) ? list : [];
    return Promise.all(list.map(rewrite));
  };
})();
// --- end muxed variant ---

// --- Morrow: play check (shared snippet, keep identical across providers) ---
// Runs last on every stream list:
// 1. Play check (when MORROW_NET_CHECK is true for this provider): open each stream the way the
//    player does, with its own headers: HLS = playlist -> first variant -> first segment; files =
//    128 KB read 1 MB into the file. Dropped: HTTP errors, unreachable hosts, HTML/JSON error
//    pages, image-wrapped segments, ZIP archives, Drive mirrors over quota. Hosts reading under
//    0.2 MB/s stay, listed last. Checks run in parallel, 2-2.5 s at most; a link still being
//    checked then is kept after the checked ones (a Worker file mirror only if nothing checked out).
// 2. Status for the app: behaviorHints.morrowCheck = "ok" (media bytes read), "responds" (the URL
//    answered, media not confirmed) or "unknown" (not checked); behaviorHints.seekable = false
//    when the host ignores byte ranges.
// 3. Clean names (no check emoji / "Working" / "Unverified" text, no zero-width sort tags) and a
//    clear Hindi label: "(Hindi) " in front and language "hi" for every stream with Hindi audio
//    (name/title/language, or a Hindi AUDIO rendition in the HLS master when it was read).
var MORROW_NET_CHECK = false; // per provider: network play check on (true) or status/labels only (false)
(function () {
  if (typeof module === "undefined" || !module.exports || typeof module.exports.getStreams !== "function") return;
  var NET = typeof MORROW_NET_CHECK !== "undefined" && MORROW_NET_CHECK === true;
  var HINDI_RE = /\bhindi\b|\bhin\b|\[\s*hi\s*\]|\(\s*hi\s*\)|हिन्दी|हिंदी/i;
  var NO_RANGE_RE = /^https:\/\/video-downloads\.googleusercontent\.com\//i;
  var CHECK_MS = 2500, TOTAL_MS = 6000, SLOW_BPS = 200000, SAMPLE = 131072;
  var inner = module.exports.getStreams;
  function hdrs(stream, extra) {
    var h = {}, src = (stream && stream.headers) || {};
    Object.keys(src).forEach(function (k) { if (src[k] != null && String(src[k]) !== "") h[k] = String(src[k]); });
    if (!Object.keys(h).some(function (k) { return k.toLowerCase() === "user-agent"; })) h["User-Agent"] = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
    return Object.assign(h, extra || {});
  }
  function get(url, headers, ms) { return fetch(url, { headers: headers, timeoutMs: Math.max(800, ms) }); }
  function bytes(res, max) {
    var len = Number(res.headers && res.headers.get && res.headers.get("content-length")) || 0;
    if (res.status === 200 && len > 4 * max) return Promise.resolve(null); // range ignored: don't pull the whole file
    if (typeof res.arrayBuffer === "function") return res.arrayBuffer().then(function (b) { return new Uint8Array(b); });
    return res.text().then(function (t) { var a = new Uint8Array(Math.min(t.length, max)); for (var i = 0; i < a.length; i++) a[i] = t.charCodeAt(i) & 255; return a; });
  }
  // HTTP errors are final; status 0 = no answer: a timeout is "unknown", a refused/unresolvable host is dead.
  function failed(res) {
    if (!res || !res.status) return /timed? ?out/i.test(String(res && res.statusText || "timeout")) ? { state: "unknown" } : { state: "dead" };
    return res.status >= 400 ? { state: "dead" } : null;
  }
  function head(a, n) { var s = ""; for (var i = 0; i < Math.min(n, a.length); i++) s += String.fromCharCode(a[i]); return s; }
  // "bad" = not media a player can read; "" = looks fine (or encrypted, which can't be judged).
  function badBytes(a, ct) {
    if (!a || !a.length) return "empty";
    var s = head(a, 64), t = s.replace(/^[\s﻿]+/, "").toLowerCase();
    if (/^<(!doctype|html|head|body|\?xml(?![\s\S]*mpd))/.test(t) || /^\{\s*"/.test(t) || /^error code/.test(t)) return "html/json";
    if (/^\x89png|^gif8|^\xff\xd8\xff|^bm/.test(s.toLowerCase()) || /^riff....webp/.test(s.toLowerCase())) return "image";
    if (/^pk\x03\x04/.test(s.toLowerCase()) || /zip|x-rar/.test(ct)) return "archive";
    return "";
  }
  function firstUri(text, base) {
    var lines = text.split(/\r?\n/).map(function (l) { return l.trim(); }), variant = false;
    for (var i = 0; i < lines.length; i++) {
      if (/^#EXT-X-STREAM-INF/.test(lines[i])) variant = true;
      else if (lines[i] && lines[i].charAt(0) !== "#") return { uri: new URL(lines[i], base).toString(), variant: variant };
    }
    return null;
  }
  // -> {state: "ok"|"dead"|"unknown", bps}
  async function check(stream, ms) {
    var t0 = Date.now(), left = function () { return ms - (Date.now() - t0); };
    var url = String(stream.url || "");
    var isHls = /m3u8|hls/i.test(String(stream.type || "")) || /\.m3u8|\/hls|\/playlist|master\.txt|\.txt(\?|$)|m3u8/i.test(url);
    var isDash = /mpd|dash/i.test(String(stream.type || "")) || /\.mpd(\?|$)/i.test(url);
    if (isDash) return { state: "unknown" };
    // Google's generated files ignore byte ranges (a check would pull the whole file); their providers check them.
    if (NO_RANGE_RE.test(url)) return { state: "skip" };
    if (!isHls) {
      // Files: a ranged read 1 MB in (Drive-backed mirrors over quota refuse it; tiny ranges pass).
      var res = await get(url, hdrs(stream, { Range: "bytes=1048576-" + (1048576 + SAMPLE - 1) }), left());
      if (res.status === 416) res = await get(url, hdrs(stream, { Range: "bytes=0-" + (SAMPLE - 1) }), left());
      if (failed(res)) return failed(res);
      var ct = String(res.headers.get("content-type") || "").toLowerCase();
      if (/text\/html|json/.test(ct)) return { state: "dead" };
      var t1 = Date.now(), body = await bytes(res, SAMPLE);
      if (!body) return { state: "responds", seekable: false };
      if (/^#EXTM3U/.test(head(body, 16).replace(/^[\s﻿]+/, ""))) isHls = true;
      else {
        if (res.status === 206 ? /html\/json|archive/.test(badBytes(body, ct)) : badBytes(body, ct)) return { state: "dead" };
        return { state: "ok", seekable: res.status === 206, bps: body.length / Math.max(0.05, (Date.now() - t0 - Math.min(t1 - t0, 300)) / 1000) };
      }
    }
    var cur = url, text = "", base = url, hindi = false;
    for (var hop = 0; hop < 3; hop++) {
      var r = await get(cur, hdrs(stream), left());
      if (failed(r)) return failed(r);
      base = r.url || cur;
      if ((Number(r.headers.get("content-length")) || 0) > 4 * SAMPLE) return { state: "responds" }; // a file, not a playlist
      text = String(await r.text()).replace(/^[\s﻿]+/, "");
      if (!/^#EXTM3U/.test(text)) return { state: "dead" };
      if (/#EXT-X-MEDIA:[^\n]*TYPE=AUDIO[^\n]*(LANGUAGE="(hi|hin|hindi)[^"]*"|NAME="[^"]*hindi)/i.test(text)) hindi = true;
      var next = firstUri(text, base);
      if (!next) return { state: "dead" };
      if (!next.variant) break;
      cur = next.uri;
    }
    var seg = firstUri(text, base);
    if (!seg || seg.variant) return { state: "responds", hindi: hindi };
    var mapUri = (text.match(/#EXT-X-MAP:[^\n]*URI="([^"]+)"/) || [])[1];
    var encrypted = /#EXT-X-KEY:METHOD=(AES|SAMPLE)/.test(text);
    var s0 = Date.now();
    var sr = await get(seg.uri, hdrs(stream, { Range: "bytes=0-" + (SAMPLE - 1) }), left());
    if (failed(sr)) return failed(sr);
    var sct = String(sr.headers.get("content-type") || "").toLowerCase();
    var s1 = Date.now(), sb = await bytes(sr, SAMPLE);
    if (!sb) return { state: "responds", hindi: hindi };
    var bad = badBytes(sb, sct);
    if (bad && !(encrypted && bad !== "empty" && !/html\/json/.test(bad))) return { state: "dead" };
    if (encrypted && bad) return { state: "responds", hindi: hindi };
    if (mapUri) { try { var mr = await get(new URL(mapUri, base).toString(), hdrs(stream), left()); if (failed(mr)) return failed(mr); } catch (e) {} }
    return { state: "ok", hindi: hindi, bps: sb.length / Math.max(0.05, (Date.now() - s0 - Math.min(s1 - s0, 300)) / 1000) };
  }

  // Check marks the providers used to put in names/titles ("✅ Working", "⚠️ Unverified", ...).
  function clean(text) {
    return String(text || "").replace(/[\u200b\u200c\u200d\ufeff]/g, "")
      .replace(/(\s*\|)?\s*(\u2705|\u2611\ufe0f?|\u2714\ufe0f?|\u26a0\ufe0f?)\s*(working|checked|verified|unverified|unchecked)?/gi, function (m, pipe) { return pipe ? "" : " "; })
      .replace(/[ \t]{2,}/g, " ").replace(/[ \t]+$/gm, "").replace(/\|[ \t]*$/gm, "").replace(/[ \t]+$/gm, "").trim();
  }
  // Status when no network check ran here: a provider check mark means the URL answered.
  function hintState(s) {
    var t = String(s.name || "") + " " + String(s.title || "");
    if (/\u2705|\bworking\b|\bchecked\b/i.test(t) && !/unverified|unchecked/i.test(t)) return "responds";
    return "unknown";
  }
  function finish(s, v) {
    var bh = s.behaviorHints = Object.assign({}, s.behaviorHints || {});
    if (!bh.morrowCheck) {
      if (!v) bh.morrowCheck = hintState(s);
      else if (v.state === "ok") bh.morrowCheck = "ok";
      else if (v.state === "responds") bh.morrowCheck = "responds";
      else if (v.state === "skip") bh.morrowCheck = hintState(s) === "responds" ? "responds" : "unknown";
      else bh.morrowCheck = "unknown";
    }
    if (NO_RANGE_RE.test(String(s.url || "")) || (v && v.seekable === false)) bh.seekable = false;
    if (v && v.bps) bh.morrowSpeedMBps = Math.round(v.bps / 1e4) / 100;
    s.name = clean(s.name);
    if (typeof s.title === "string") s.title = clean(s.title);
    if (typeof s.description === "string") s.description = clean(s.description);
    var lang = String(s.language || "").toLowerCase();
    var hindi = (v && v.hindi) || lang === "hi" || lang === "hin" || lang.indexOf("hindi") !== -1 ||
      HINDI_RE.test(String(s.name || "") + " " + String(s.title || "") + " " + String(s.description || ""));
    if (hindi) {
      if (!/^\(Hindi\)/.test(s.name)) s.name = ("(Hindi) " + s.name.replace(/\s*\(Hindi\)\s*/, " ")).trim();
      s.language = "hi";
    }
    return s;
  }
  module.exports.getStreams = async function () {
    var started = Date.now();
    var list = await inner.apply(this, arguments);
    if (!Array.isArray(list) || !list.length) return Array.isArray(list) ? list : [];
    if (!NET) return list.map(function (s) { return s && typeof s === "object" ? finish(s, null) : s; });
    var ms = Math.max(2000, Math.min(CHECK_MS, TOTAL_MS - (Date.now() - started)));
    var verdicts = await Promise.all(list.map(function (s) {
      if (!s || !s.url || s.noPlayCheck) return Promise.resolve({ state: "skip" });
      var timer;
      return Promise.race([
        check(s, ms).catch(function () { return { state: "unknown" }; }),
        new Promise(function (resolve) { timer = setTimeout(function () { resolve({ state: "unknown" }); }, ms); })
      ]).then(function (v) { clearTimeout(timer); return v; });
    }));
    var out = [], anyOk = verdicts.some(function (v) { return v.state === "ok"; });
    list.forEach(function (s, i) {
      var v = verdicts[i];
      if (!s || v.state === "dead") return;
      // Unchecked Drive-backed Worker mirrors are mostly over quota: keep them only if nothing checked out.
      if (v.state === "unknown" && anyOk && /^https?:\/\/[^\/?#]+\.workers\.dev\//i.test(String(s.url)) && !/m3u8|hls/i.test(String(s.type || "") + s.url)) return;
      if (s.noPlayCheck) delete s.noPlayCheck;
      var slow = v.state === "ok" && v.bps > 0 && v.bps < SLOW_BPS;
      finish(s, v);
      if (slow) {
        s.behaviorHints.morrowSlow = true;
        s.title = String(s.title || "") + (s.title ? "\n" : "") + "Slow host (" + (v.bps / 1e6).toFixed(2) + " MB/s)";
      }
      out.push({ s: s, rank: v.state === "ok" ? (slow ? 2 : 0) : v.state === "unknown" ? 1 : 0.5, i: i });
    });
    out.sort(function (a, b) { return (a.rank - b.rank) || (a.i - b.i); });
    return out.map(function (o) { return o.s; });
  };
})();
// --- end play check ---
