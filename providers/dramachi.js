// DramaChi adapter for Morrow.
// Morrow implementation of the public API flow documented by MovieBox-TUI.
// This adapter only returns the requested, exact episode and labels the source language.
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

const DRAMACHI_API = 'https://api.nodeobjects.com/';
const TMDB_API = 'https://api.themoviedb.org/3';
const TMDB_KEY = '1865f43a0549ca50d341dd9ab8b29f49';
const DRAMACHI_HEADERS = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36',
    'Accept': 'application/json, text/plain, */*',
    'Referer': 'https://dramachi.com/'
};

function normalizeTitle(value) {
    return String(value || '').normalize('NFKD').toLowerCase()
        .replace(/[’'`]/g, '')
        .replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ');
}

async function getJson(url, headers = DRAMACHI_HEADERS) {
    const response = await fetch(url, { headers });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    return response.json();
}

function apiUrl(params) {
    return DRAMACHI_API + '?' + new URLSearchParams(params).toString();
}

async function getTmdbTitle(id) {
    const response = await getJson(
        `${TMDB_API}/tv/${encodeURIComponent(String(id))}?api_key=${TMDB_KEY}&language=en-US`,
        { 'Accept': 'application/json', 'User-Agent': DRAMACHI_HEADERS['User-Agent'] }
    );
    return {
        title: response.name || response.original_name || '',
        originalTitle: response.original_name || '',
        year: String(response.first_air_date || '').slice(0, 4)
    };
}

function chooseExactTitle(items, tmdb) {
    const target = normalizeTitle(tmdb.title);
    const original = normalizeTitle(tmdb.originalTitle);
    return (items || []).find(item => {
        const title = normalizeTitle(item.title || item.common_title);
        const year = String(item.year || '').slice(0, 4);
        const titleMatches = title && (title === target || title === original);
        const yearMatches = !tmdb.year || !year || year === tmdb.year;
        return titleMatches && yearMatches;
    }) || null;
}

function languageLabel(rip, version) {
    const label = `${rip || ''} ${version || ''}`.toLowerCase();
    if (/\b(hindi|hi\s*dub|indian\s*dub)\b/.test(label)) return 'hi';
    if (/\b(eng|english|dub)\b/.test(label)) return 'en';
    if (/\b(sub|subbed|original)\b/.test(label)) return 'ko';
    return 'und';
}

function episodeMatches(item, season, episode) {
    const text = `${item.f_title || ''} ${item.title || ''} ${item.rip || ''}`;
    const match = text.match(/\bS\s*0*(\d{1,2})\s*E\s*0*(\d{1,3})\b/i);
    return !!match && Number(match[1]) === Number(season) && Number(match[2]) === Number(episode);
}

function getEpisodeList(payload) {
    if (Array.isArray(payload && payload.episode_list)) return payload.episode_list;
    if (Array.isArray(payload && payload.data)) return payload.data;
    return [];
}

async function resolveFile(item, title, season, episode, language) {
    const result = await getJson(apiUrl({ interface: 'getFile', fid: item.fid, findex: item.disk || '1' }));
    const info = Array.isArray(result && result.fileInfo) ? result.fileInfo[0] : null;
    const host = result && result.hostInfo && result.hostInfo.host;
    if (!info || !host || !info.url) return null;
    const url = /^https?:\/\//i.test(info.url)
        ? info.url
        : `https://${host}/cdn/${String(info.url).replace(/^\/+/, '')}`;
    if (!/^https?:\/\//i.test(url) || /\/other\/|placeholder/i.test(url)) return null;

    const quality = String(item.quality || 'HD').match(/\b(2160p|1440p|1080p|720p|540p|480p|360p)\b/i)?.[1] || 'HD';
    const audio = language === 'hi' ? 'Hindi Dub' : language === 'en' ? 'English Dub' : language === 'ko' ? 'Original' : 'Audio';
    return {
        provider: 'DramaChi',
        name: `DramaChi | ${audio} | ${quality}`,
        title: `${title} S${String(season).padStart(2, '0')}E${String(episode).padStart(2, '0')} · ${audio}`,
        url,
        quality,
        language,
        type: String(info.ext || 'mp4').toLowerCase(),
        headers: DRAMACHI_HEADERS,
        size: item.size || ''
    };
}

async function getStreams(tmdbId, mediaType, season, episode) {
    if (!['tv', 'series'].includes(String(mediaType || '').toLowerCase())) return [];
    const s = Number(season);
    const e = Number(episode);
    if (!Number.isInteger(s) || s < 1 || !Number.isInteger(e) || e < 1) return [];

    try {
        const tmdb = await getTmdbTitle(tmdbId);
        if (!tmdb.title) return [];
        const search = await getJson(apiUrl({ interface: 'search', q: tmdb.title, filter: 'all', page: '1' }));
        const match = chooseExactTitle(search && search.data, tmdb);
        if (!match || !match.id) return [];

        const details = await getJson(apiUrl({ interface: 'title_v2', id: match.id }));
        const album = Array.isArray(details && details.album) ? details.album[0] : null;
        if (!album || normalizeTitle(album.title) !== normalizeTitle(match.title)) return [];
        const seasonKey = Object.keys(details.seasons || {}).find(key => {
            const parsed = key.match(/season\s*0*(\d+)/i);
            return parsed && Number(parsed[1]) === s;
        });
        if (!seasonKey) return [];

        const versions = details.seasons[seasonKey].versions || [];
        const orderedVersions = versions.slice().sort((a, b) => {
            const la = languageLabel(a.rip, a.version_name);
            const lb = languageLabel(b.rip, b.version_name);
            return (la === 'hi' ? 0 : 1) - (lb === 'hi' ? 0 : 1);
        });
        const streams = [];
        for (const version of orderedVersions) {
            if (!version || !version.rip) continue;
            const list = await getJson(apiUrl({ interface: 'eplist', season: version.rip, id: match.id }));
            const item = getEpisodeList(list).find(row => episodeMatches(row, s, e));
            if (!item || !item.fid) continue;
            const language = languageLabel(item.rip || version.rip, version.version_name);
            const stream = await resolveFile(item, tmdb.title, s, e, language);
            if (stream && !streams.some(existing => existing.url === stream.url)) streams.push(stream);
        }
        return streams;
    } catch (error) {
        console.error('[DramaChi] ' + (error && error.message || error));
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
