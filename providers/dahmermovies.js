// DahmerMovies — open directory index at a.111477.xyz, proxied through p.111477.xyz.
// Readable rewrite of the previous obfuscated build (same endpoints/output shape).
// 2026-12: TV results are now filtered to the requested episode (previously the
// first five files of the season folder were returned regardless of episode),
// and the "Season 01" / "Season 1" folder variants are probed in parallel.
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

console.log("[DahmerMovies] Initializing Scraper");
var TMDB_API_KEY = "439c478a771f35c05022f9feabcca01c";
var DAHMER_MOVIES_API = "https://a.111477.xyz";
var DAHMER_WORKER_API = "https://p.111477.xyz/bulk?u=";
var UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";
var REQUEST_TIMEOUT_MS = 10000;
var MAX_RESULTS = 5;

async function makeRequest(url) {
  try {
    const request = fetch(url, { headers: { "User-Agent": UA, Referer: DAHMER_MOVIES_API + "/" } });
    const timeout = new Promise((resolve) => setTimeout(() => resolve({ ok: false, timedOut: true }), REQUEST_TIMEOUT_MS));
    return await Promise.race([request, timeout]);
  } catch (e) {
    return { ok: false };
  }
}

function parseLinks(html) {
  const links = [];
  const rowRe = /<tr[^>]*>([\s\S]*?)<\/tr>/gi;
  let row;
  while ((row = rowRe.exec(html)) !== null) {
    const cells = row[1];
    const anchor = cells.match(/<a[^>]*href=["']([^"']*)["'][^>]*>([^<]*)<\/a>/i);
    const size = cells.match(/<td[^>]*>(\d+(?:\.\d+)?\s?[KMGT]B)<\/td>/i);
    if (!anchor) continue;
    const href = anchor[1];
    const text = anchor[2].trim();
    if (text && href !== "../" && /\.(mkv|mp4|avi|webm|m3u8)$/i.test(text)) {
      links.push({ text, href, size: size ? size[1].trim() : "N/A" });
    }
  }
  return links;
}

function matchesEpisode(fileName, season, episode) {
  const s = Number(season);
  const e = Number(episode);
  const re = /\bS(\d{1,2})\s*E(\d{1,3})(?:\s*-?\s*E?(\d{1,3}))?/gi;
  let m;
  while ((m = re.exec(fileName)) !== null) {
    if (Number(m[1]) !== s) continue;
    const first = Number(m[2]);
    const last = m[3] ? Number(m[3]) : first;
    if (e >= first && e <= last) return true;
  }
  const alt = fileName.match(/\b(\d{1,2})x(\d{1,3})\b/i);
  return !!alt && Number(alt[1]) === s && Number(alt[2]) === e;
}

async function fetchFirstOk(urls) {
  // Probe every candidate folder at once and keep the first one (in priority order) that exists.
  const responses = await Promise.all(urls.map(async (url) => {
    const res = await makeRequest(url);
    if (!res || !res.ok) return null;
    try {
      return { url, html: await res.text() };
    } catch (e) {
      return null;
    }
  }));
  return responses.find(Boolean) || null;
}

async function invokeDahmerMovies(title, year, season = null, episode = null) {
  const cleanTitle = title.replace(/:/g, "");
  const isTv = season !== null && season !== undefined;
  const paths = isTv
    ? [
        "/tvs/" + encodeURIComponent(cleanTitle) + "/Season%20" + (season < 10 ? "0" + season : season) + "/",
        "/tvs/" + encodeURIComponent(cleanTitle) + "/Season%20" + season + "/"
      ]
    : ["/movies/" + encodeURIComponent(cleanTitle + " (" + year + ")") + "/"];

  const listing = await fetchFirstOk(paths.map((p) => DAHMER_MOVIES_API + p));
  if (!listing) return [];

  let files = parseLinks(listing.html);
  if (isTv && episode !== null && episode !== undefined) {
    files = files.filter((f) => matchesEpisode(f.text, season, episode));
  }
  files.sort((a, b) => /2160p|4k/i.test(b.text) - /2160p|4k/i.test(a.text));

  const plainTitle = /^[a-zA-Z0-9\s?!\-:]+$/.test(title);
  return files.slice(0, MAX_RESULTS).map((file) => {
    let fileUrl;
    if (file.href.startsWith("http")) {
      fileUrl = file.href;
    } else if (file.href.includes("/movies/") || file.href.includes("/tvs/")) {
      fileUrl = DAHMER_MOVIES_API + (file.href.startsWith("/") ? "" : "/") + file.href;
    } else {
      fileUrl = listing.url + file.href;
    }
    fileUrl = decodeURI(fileUrl.replace(/([^:]\/)\/+/g, "$1"));

    const name = file.text;
    let language = "Original";
    if (/\b(HIN|TAM|TEL|Multi|Dual|DUB|Multi-Audio|MULTI)\b/i.test(name)) language = "Multi Audio";
    else if (plainTitle && /\b(Eng|English)\b/i.test(name)) language = "English";
    const ext = name.match(/\.(mkv|mp4|m3u8|avi|webm)$/i);
    const format = ext ? ext[1].toUpperCase() : "LINK";
    const qualityMatch = name.match(/\b(2160p|1080p|720p|4k)\b/i);
    const quality = qualityMatch ? qualityMatch[0] : "1080p";
    const label = name.replace(/\.(mkv|mp4|avi|webm|m3u8)$/i, "").replace(/[\[\]()._-]/g, " ").replace(/\s+/g, " ").trim();

    return {
      name: "DahmerMovies",
      title: "📺 " + quality + "  |  🌐 " + language + "  |  💾 " + file.size + "  |  🎞️ " + format + "  |  ℹ️ " + label,
      url: DAHMER_WORKER_API + encodeURI(fileUrl),
      quality: quality.toLowerCase(),
      headers: {
        "User-Agent": UA,
        Referer: DAHMER_MOVIES_API + "/",
        Connection: "keep-alive",
        Accept: "*/*",
        Range: "bytes=0-"
      },
      provider: "dahmermovies"
    };
  });
}

async function proxyServes(stream) {
  try {
    const headers = Object.assign({}, stream.headers, { Range: "bytes=0-1" });
    const res = await Promise.race([
      fetch(stream.url, { headers, timeoutMs: 6000 }),
      new Promise((resolve) => setTimeout(() => resolve(null), 6500))
    ]);
    if (!res || !res.status) return true; // slow is not proof of dead
    const type = String((res.headers && res.headers.get && res.headers.get("content-type")) || "");
    return res.status < 400 && !/text\/html/i.test(type);
  } catch (e) {
    return true;
  }
}

async function getStreams(tmdbId, mediaType = "movie", season = null, episode = null) {
  try {
    const type = mediaType === "tv" ? "tv" : "movie";
    const res = await makeRequest("https://api.themoviedb.org/3/" + type + "/" + tmdbId + "?api_key=" + TMDB_API_KEY);
    if (!res || !res.ok) return [];
    const data = await res.json();
    const title = type === "tv" ? data.name : data.title;
    const date = type === "tv" ? data.first_air_date : data.release_date;
    const year = date ? date.substring(0, 4) : undefined;
    if (!title) return [];
    const streams = await invokeDahmerMovies(title, year, type === "tv" ? Number(season || 1) : null, type === "tv" ? Number(episode || 1) : null);
    // All links go through the same p.111477.xyz proxy; if it is refusing (Cloudflare
    // challenge / 403), none of them will play, so list nothing rather than dead links.
    if (streams.length && !(await proxyServes(streams[0]))) {
      console.log("[DahmerMovies] Proxy refused the first link; skipping results");
      return [];
    }
    return streams;
  } catch (e) {
    console.log("[DahmerMovies] Error: " + (e && e.message ? e.message : e));
    return [];
  }
}

if (typeof module !== "undefined") {
  module.exports = { getStreams: getStreams };
} else {
  global.getStreams = getStreams;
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
