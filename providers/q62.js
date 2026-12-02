// Q62 1.0.0 (2026-12) — q62flix.ws self-hosted catalogue: multi-audio HLS (often incl. Hindi) with subtitles.
// endpoint reference: https://github.com/Diegiwg/nuvio-repos (no license stated)
// Flow: TMDB title -> api.q62flix.ws/{movie|tvshow}?q= (rows carry tmdbId, matched exactly)
//   -> .../releases -> .../release?releaseId= gives a tokenised master.m3u8 path on proxy.7movie.ws.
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

const Q62_SITE = 'https://q62flix.ws';
const Q62_API = 'https://api.q62flix.ws';
const Q62_PROXY = 'https://proxy.7movie.ws';
const Q62_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const Q62_HEADERS = { 'User-Agent': Q62_UA, Referer: Q62_SITE + '/', Accept: 'application/json' };
const Q62_TMDB_KEY = '439c478a771f35c05022f9feabcca01c';

async function q62Fetch(url, options, timeoutMs) {
    let timer;
    try {
        return await Promise.race([
            fetch(url, options),
            new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('timeout')), timeoutMs || 9000); })
        ]);
    } finally { if (timer !== undefined) clearTimeout(timer); }
}

async function q62Json(url, headers) {
    const res = await q62Fetch(url, { headers: headers || Q62_HEADERS });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return res.json();
}

function q62Lang(code) {
    const c = String(code || '').toLowerCase().split('-')[0];
    const names = { en: 'English', hi: 'Hindi', es: 'Spanish', fr: 'French', de: 'German', it: 'Italian', ru: 'Russian', uk: 'Ukrainian', tr: 'Turkish', ja: 'Japanese', ko: 'Korean', pt: 'Portuguese', ta: 'Tamil', te: 'Telugu', zh: 'Chinese', ar: 'Arabic', pl: 'Polish' };
    return names[c] || c.toUpperCase();
}

function q62Quality(release, meta) {
    const heights = (release.video || []).map(v => Number(v.resolution) || 0);
    const max = heights.length ? Math.max.apply(null, heights) : 0;
    const res = String(meta && meta.resolution || '');
    if (max >= 2000 || /UHD|2160|4K/i.test(res)) return '2160p';
    if (max >= 1000 || /1080/.test(res)) return '1080p';
    if (max >= 700 || /720/.test(res)) return '720p';
    if (max >= 470) return '480p';
    return max ? max + 'p' : 'Auto';
}

async function q62Search(kind, titles, tmdbId) {
    for (const title of titles) {
        if (!title) continue;
        let url = Q62_API + '/' + kind + '?q=' + encodeURIComponent(title) + '&page=0&size=20';
        if (kind === 'tvshow') url += '&isAnime=false';
        try {
            const data = await q62Json(url);
            const hit = (data && data.content || []).find(row => Number(row.tmdbId) === Number(tmdbId));
            if (hit) return hit;
        } catch (_) {}
    }
    return null;
}

// Sum of #EXTINF in the first variant playlist, in minutes (0 when unknown).
async function q62Minutes(masterUrl, masterText, headers) {
    try {
        const line = masterText.split(String.fromCharCode(10)).map(l => l.trim()).find(l => l && !l.startsWith('#'));
        if (!line) return 0;
        const res = await q62Fetch(new URL(line.trim(), masterUrl).toString(), { headers }, 6000);
        if (!res.ok) return 0;
        let total = 0;
        (await res.text()).replace(/#EXTINF:([\d.]+)/g, (_, d) => { total += Number(d) || 0; return _; });
        return total / 60;
    } catch (_) { return 0; }
}

async function q62Releases(base, label, expectMinutes, minShare) {
    let list = [];
    try { list = await q62Json(base + '/releases'); } catch (_) { return []; }
    if (!Array.isArray(list)) return [];
    const out = await Promise.all(list.slice(0, 6).map(async meta => {
        try {
            const rel = await q62Json(base + '/release?releaseId=' + encodeURIComponent(meta.id));
            const path = String(rel && rel.m3u8Url || '');
            if (!path) return null;
            const url = /^https?:/i.test(path) ? path : Q62_PROXY + path;
            const headers = { 'User-Agent': Q62_UA, Referer: Q62_SITE + '/', Origin: Q62_SITE };
            // Check the tokenised master playlist before listing it.
            const head = await q62Fetch(url, { headers }, 6000);
            if (!head.ok) return null;
            const text = (await head.text()).trimStart();
            if (!text.startsWith('#EXTM3U')) return null;
            // Some releases are partial encodes: drop those clearly shorter than the title's runtime.
            const minutes = await q62Minutes(url, text, headers);
            if (expectMinutes > 0 && minutes > 0 && minutes < expectMinutes * minShare) return null;
            const audio = [];
            (rel.audios || []).forEach(a => { const n = q62Lang(a.language); if (audio.indexOf(n) < 0) audio.push(n); });
            const subtitles = (rel.subtitles || []).filter(s => s && s.url && String(s.type || '').toUpperCase() !== 'FORCED')
                .map(s => ({ url: /^https?:/i.test(s.url) ? s.url : Q62_PROXY + s.url, language: String(s.language || 'und').split('-')[0], name: s.label || s.name || q62Lang(s.language), headers }));
            const quality = q62Quality(rel, meta);
            const hasHindi = (rel.audios || []).some(a => /^hi/i.test(String(a.language || '')));
            return {
                name: 'Q62 · ' + (meta.ripType || 'Release') + (hasHindi ? ' · Hindi' : ''),
                title: label + ' · ' + quality + (quality === '2160p' ? ' 4K' : '') + (audio.length ? ' · Audio: ' + audio.join(', ') : ''),
                url, quality, type: 'm3u8', headers,
                language: hasHindi ? 'hi' : (audio[0] === 'English' ? 'en' : 'und'),
                provider: 'Q62', subtitles
            };
        } catch (_) { return null; }
    }));
    return out.filter(Boolean);
}

async function getStreams(tmdbId, mediaType, season, episode) {
    const type = mediaType === 'movie' ? 'movie' : (mediaType === 'tv' || mediaType === 'series') ? 'tv' : null;
    const id = String(tmdbId || '').replace(/^tmdb:/, '');
    if (!type || !/^\d+$/.test(id)) return [];
    const s = Number(season), e = Number(episode);
    if (type === 'tv' && (!(s > 0) || !(e > 0))) return [];
    const key = (typeof globalThis.TMDB_API_KEY === 'string' && globalThis.TMDB_API_KEY.trim()) || Q62_TMDB_KEY;
    try {
        const info = await q62Json('https://api.themoviedb.org/3/' + type + '/' + id + '?api_key=' + key, { Accept: 'application/json' });
        const name = info.title || info.name;
        if (!name) return [];
        const original = info.original_title || info.original_name;
        const titles = [name, original !== name ? original : null, name.replace(/[:\-–].*$/, '').trim() !== name ? name.replace(/[:\-–].*$/, '').trim() : null];
        const row = await q62Search(type === 'movie' ? 'movie' : 'tvshow', titles, id);
        if (!row || !row.id) return [];
        if (type === 'movie') {
            const year = String(info.release_date || '').slice(0, 4);
            return q62Releases(Q62_API + '/movie/' + encodeURIComponent(row.id), name + (year ? ' (' + year + ')' : ''), Number(info.runtime) || 0, 0.9);
        }
        const seasons = await q62Json(Q62_API + '/tvshow/' + encodeURIComponent(row.id) + '/season');
        const sRow = (Array.isArray(seasons) ? seasons : []).find(x => Number(x.seasonNumber) === s);
        if (!sRow) return [];
        const eps = await q62Json(Q62_API + '/season/' + encodeURIComponent(sRow.id) + '/episode');
        const eRow = (Array.isArray(eps) ? eps : []).find(x => Number(x.episodeNumber) === e);
        if (!eRow) return [];
        return q62Releases(Q62_API + '/season/' + encodeURIComponent(sRow.id) + '/episode/' + encodeURIComponent(eRow.id),
            name + ' S' + String(s).padStart(2, '0') + 'E' + String(e).padStart(2, '0'), Number(eRow.runtime) || 0, 0.6);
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
