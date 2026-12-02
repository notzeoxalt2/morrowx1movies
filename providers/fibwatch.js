// FibWatch (fibwatch.art)
// 2026-12 rewrite: the site now serves the direct b-cdn file in a <source src> on every
// /watch/ page, and /ajax/resolution_switcher.php returns /watch/<id> pages (not shortener
// links), so the old shortener parser found nothing. Series episodes are listed by
// /ajax/episodes.php with a "display" field (S01E01, S01E04-05, "S02" season packs).
// Search must use a mobile UA (desktop UA gets a Cloudflare challenge). The b-cdn files
// require a fibwatch Referer.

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

var BASE_URL = "https://fibwatch.art";
var TMDB_API_KEY = "439c478a771f35c05022f9feabcca01c";
var REQUEST_TIMEOUT_MS = 10000;
var BROWSER_UA = "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Mobile Safari/537.36";
var HEADERS = {
  "User-Agent": BROWSER_UA,
  Referer: BASE_URL + "/"
};
var PLAYBACK_HEADERS = {
  "User-Agent": BROWSER_UA,
  Referer: BASE_URL + "/"
};
var QUALITY_RANK = { "4K": 5, "1080p": 4, "720p": 3, "480p": 2, "360p": 1, Unknown: 0 };

function withTimeout(promise, ms) {
  return new Promise(function (resolve, reject) {
    var t = setTimeout(function () { reject(new Error("timeout")); }, ms || REQUEST_TIMEOUT_MS);
    promise.then(function (v) { clearTimeout(t); resolve(v); }, function (e) { clearTimeout(t); reject(e); });
  });
}

function getText(url, referer) {
  var h = Object.assign({}, HEADERS);
  if (referer) h.Referer = referer;
  return withTimeout(fetch(url, { headers: h })).then(function (r) { return r.ok ? r.text() : ""; }).catch(function () { return ""; });
}

function getJson(url, referer) {
  return getText(url, referer).then(function (t) {
    try { return JSON.parse(t); } catch (e) { return null; }
  });
}

function absUrl(u) {
  if (!u) return "";
  u = u.replace(/\\\//g, "/");
  return /^https?:/.test(u) ? u : BASE_URL + (u.charAt(0) === "/" ? "" : "/") + u;
}

function extractQuality(s) {
  s = (s || "").toLowerCase();
  if (s.indexOf("2160") !== -1 || s.indexOf("4k") !== -1) return "4K";
  if (s.indexOf("1080") !== -1) return "1080p";
  if (s.indexOf("720") !== -1) return "720p";
  if (s.indexOf("480") !== -1) return "480p";
  if (s.indexOf("360") !== -1) return "360p";
  return "Unknown";
}

function normalize(s) {
  return String(s || "").toLowerCase().replace(/&amp;/g, "&").replace(/[^a-z0-9]+/g, " ").trim();
}

function searchSite(title) {
  return getText(BASE_URL + "/search?keyword=" + encodeURIComponent(title) + "&page_id=1").then(function (html) {
    var $ = cheerio.load(html || "");
    var out = [];
    $("div.video-thumb").each(function (i, el) {
      var href = $("a", el).attr("href");
      var t = $("p.hptag", el).text().trim() || $("img", el).attr("alt") || "";
      if (href) out.push({ title: t.replace(/^[\s⁣​]+/, ""), url: absUrl(href) });
    });
    return out;
  });
}

// Title must start with the TMDB title followed by "(year)" (movies) or "(...)" (series).
function matchesTitle(itemTitle, wanted, year, isTv) {
  var t = normalize(itemTitle);
  var w = normalize(wanted);
  if (t.indexOf(w + " ") !== 0) return false;
  var ym = itemTitle.match(/\((\d{4})\)/);
  if (!isTv && year && ym && Math.abs(parseInt(ym[1], 10) - year) > 1) return false;
  return true;
}

function getVideoId(html) {
  var $ = cheerio.load(html || "");
  return $("input#video-id").attr("value") || null;
}

function getSourceUrl(html) {
  var $ = cheerio.load(html || "");
  var src = $("video source").attr("src") || $("source").attr("src");
  if (!src) {
    var m = (html || "").match(/https?:\/\/[^\s"'`<>]+?\.b-cdn\.net\/[^\s"'`<>]+\.(?:mkv|mp4|m3u8)/i);
    src = m ? m[0] : null;
  }
  return src ? encodeURI(decodeURI(src)) : null;
}

// From one watch page, collect every quality variant via the resolution switcher.
function collectVariants(pageUrl, html) {
  var vid = getVideoId(html);
  var own = getSourceUrl(html);
  var base = own ? [{ url: own, page: pageUrl }] : [];
  if (!vid) return Promise.resolve(base);
  return getJson(BASE_URL + "/ajax/resolution_switcher.php?video_id=" + vid, pageUrl).then(function (j) {
    var entries = [].concat((j && j.popup) || [], (j && j.current) || []).filter(function (e) { return e && e.url; });
    var seenPages = {};
    entries = entries.filter(function (e) {
      var u = absUrl(e.url);
      if (seenPages[u] || e.selected) return false;
      seenPages[u] = true;
      return true;
    });
    return Promise.all(entries.map(function (e) {
      var u = absUrl(e.url);
      return getText(u, pageUrl).then(function (h) {
        var s = getSourceUrl(h);
        return s ? { url: s, page: u, res: e.res } : null;
      });
    })).then(function (rest) { return base.concat(rest.filter(Boolean)); });
  });
}

function buildStream(item, meta, isTv, season, episode) {
  var lower = decodeURIComponent(item.url).toLowerCase();
  var quality = extractQuality(lower);
  if (quality === "Unknown") quality = extractQuality(item.res);
  var audio = "Single-Audio", lang = "Hindi";
  if (lower.indexOf("dual") !== -1 || (lower.indexOf("hindi") !== -1 && lower.indexOf("english") !== -1)) {
    audio = "Dual-Audio"; lang = "English • Hindi";
  } else if (lower.indexOf("multi") !== -1) {
    audio = "Multi-Audio"; lang = "Multilingual";
  } else if (lower.indexOf("bangla") !== -1 || lower.indexOf("bengali") !== -1 || /\bben\b/.test(lower)) {
    lang = "Bangla";
  } else if (lower.indexOf("tamil") !== -1) {
    lang = "Tamil";
  } else if (lower.indexOf("telugu") !== -1) {
    lang = "Telugu";
  } else if (lower.indexOf("english") !== -1) {
    lang = "English";
  }
  var fmt = lower.indexOf(".mp4") !== -1 ? "MP4" : lower.indexOf(".m3u8") !== -1 ? "M3U8 / HLS" : "MKV";
  var name = meta.title || meta.name || "Unknown Title";
  var date = meta.release_date || meta.first_air_date || "";
  var year = date ? date.split("-")[0] : "N/A";
  var runtime = isTv
    ? (meta.episode_run_time && meta.episode_run_time[0] ? meta.episode_run_time[0] + " min" : "45 min")
    : (meta.runtime ? meta.runtime + " min" : "N/A");
  var header = isTv
    ? "🎬 " + name + " - S" + String(season).padStart(2, "0") + "E" + String(episode).padStart(2, "0") + " (" + year + ")"
    : "🎬 " + name + " - " + year;
  var icon = quality === "4K" ? "🌟" : "💎";
  return {
    name: "⚫ FibWatch | " + quality + " | " + audio,
    title: header + "\n" + icon + " " + quality + " | 🌍 " + lang + "\n🎞️ " + fmt + " | ⏱️ " + runtime + " | 📌 WEB-DL",
    url: item.url,
    quality: quality,
    behaviorHints: { notWebReady: false },
    headers: PLAYBACK_HEADERS
  };
}

function episodeMatches(display, season, episode) {
  var m = String(display || "").match(/S(\d{1,2})\s*E(\d{1,3})(?:\s*-\s*E?(\d{1,3}))?/i);
  if (!m) return false;
  var s = parseInt(m[1], 10), a = parseInt(m[2], 10), b = m[3] ? parseInt(m[3], 10) : a;
  if (/english/i.test(display)) return false;
  return s === season && episode >= a && episode <= b;
}

function getStreams(tmdbId, mediaType, season, episode) {
  var isTv = mediaType === "tv";
  season = season != null ? parseInt(season, 10) : null;
  episode = episode != null ? parseInt(episode, 10) : null;
  var tmdbUrl = "https://api.themoviedb.org/3/" + (isTv ? "tv" : "movie") + "/" + tmdbId + "?api_key=" + TMDB_API_KEY;

  return withTimeout(fetch(tmdbUrl)).then(function (r) { return r.json(); }).then(function (meta) {
    var title = meta.title || meta.name;
    if (!title) return [];
    var year = parseInt((meta.release_date || meta.first_air_date || "").split("-")[0], 10) || null;

    return searchSite(title).then(function (results) {
      var matches = results.filter(function (r) { return matchesTitle(r.title, title, year, isTv); });
      if (!matches.length) {
        console.log("[FibWatch] no title match among " + results.length + " results for " + title);
        return [];
      }

      var pagesP;
      if (!isTv) {
        // Each search hit is one quality of the same release; the resolution switcher of
        // the best hit enumerates the rest, so one page is enough.
        // Different releases (e.g. Hindi vs Bengali dub) are separate groups; take up to 3.
        var exactYear = matches.filter(function (r) { var m = r.title.match(/\((\d{4})\)/); return !year || (m && parseInt(m[1], 10) === year); });
        var releases = {};
        (exactYear.length ? exactYear : matches).forEach(function (r) {
          var key = normalize(r.title.replace(/\b(2160|1080|720|480|360)p\b/ig, ""));
          if (!releases[key]) releases[key] = r.url;
        });
        var firsts = Object.keys(releases).slice(0, 3).map(function (k) { return releases[k]; });
        pagesP = Promise.all(firsts.map(function (u) {
          return getText(u).then(function (html) { return collectVariants(u, html); });
        })).then(function (groups) { return [].concat.apply([], groups); });
      } else {
        var seed = matches[0].url;
        pagesP = getText(seed).then(function (html) {
          var vid = getVideoId(html);
          if (!vid) return [];
          return getJson(BASE_URL + "/ajax/episodes.php?video_id=" + vid, seed).then(function (j) {
            var eps = (j && j.episodes) || [];
            var hit = eps.find(function (e) { return episodeMatches(e.display, season, episode); });
            if (!hit) {
              console.log("[FibWatch] S" + season + "E" + episode + " not in episode list (" + eps.length + " entries)");
              return [];
            }
            var epUrl = absUrl(hit.url);
            return getText(epUrl).then(function (h) { return collectVariants(epUrl, h); });
          });
        });
      }

      return pagesP.then(function (items) {
        var seen = {};
        var streams = [];
        items.forEach(function (it) {
          if (!it || seen[it.url]) return;
          seen[it.url] = true;
          streams.push(buildStream(it, meta, isTv, season, episode));
        });
        streams.sort(function (a, b) { return (QUALITY_RANK[b.quality] || 0) - (QUALITY_RANK[a.quality] || 0); });
        return streams;
      });
    });
  }).catch(function (e) {
    console.error("[FibWatch]", e && e.message);
    return [];
  });
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { getStreams: getStreams };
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
