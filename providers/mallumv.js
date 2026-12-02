// MalluMV 1.0.0 (2026-12) — mallumv.study: Malayalam, Tamil, Telugu, Kannada and Hindi movies.
// Flow: TMDB title/year -> /search.php -> /movie/<id>/<Title>_<Year>_<Language>.xhtml -> one
// /internal/... page per release (1080p/720p HEVC/x264) -> the release's pixeldrain file, played
// through pixeldrain's /api/file/<id> (direct MKV, answers HTTP Range so it seeks).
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

const MV_BASE = 'https://mallumv.study';
const MV_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const MV_TMDB_KEY = (typeof globalThis !== 'undefined' && globalThis.TMDB_API_KEY) || '439c478a771f35c05022f9feabcca01c';
const MV_LANG = { malayalam: 'ml', tamil: 'ta', telugu: 'te', kannada: 'kn', hindi: 'hi', english: 'en', bengali: 'bn', marathi: 'mr', punjabi: 'pa' };

function mvTimed(url, options, ms) {
    let timer;
    return Promise.race([
        fetch(url, Object.assign({ timeoutMs: ms }, options || {})),
        new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('MalluMV timeout')), ms); })
    ]).finally(() => clearTimeout(timer));
}

async function mvText(url, ms) {
    const res = await mvTimed(url, { headers: { 'User-Agent': MV_UA, Accept: 'text/html,*/*', Referer: MV_BASE + '/' } }, ms || 8000);
    return res && res.ok ? await res.text() : '';
}

function mvNorm(s) {
    let t = String(s || '');
    // Some site titles are UTF-8 read as Latin-1 ("LÃ¶kah"): repair before comparing.
    if (/[Â-Ã][-¿]/.test(t)) { try { t = decodeURIComponent(escape(t)); } catch (_) { } }
    try { t = t.normalize('NFD').replace(/[̀-ͯ]/g, ''); } catch (_) { }
    return t.toLowerCase().replace(/&amp;/g, '&').replace(/[^a-z0-9]+/g, ' ').replace(/\b(the|a|an)\b/g, ' ').replace(/\s+/g, ' ').trim();
}

function mvDecode(s) {
    let t = String(s || '');
    try { t = decodeURIComponent(t); } catch (_) { }
    return t.replace(/&amp;/g, '&').replace(/^#/, '').trim();
}

function mvQuality(name) {
    const s = String(name || '');
    if (/2160p|\b4k\b/i.test(s)) return '2160p';
    const m = s.match(/\b(1080|720|480|360)p\b/i);
    if (m) return m[1] + 'p';
    return '';
}

function mvPixeldrain(html) {
    return (String(html || '').match(/https?:\/\/pixeldrain\.(?:dev|net|com)\/(?:u|api\/file)\/([A-Za-z0-9]+)/) || [])[1] || '';
}

async function mvHubcloud(url) {
    try {
        const page = await mvTimed(url, { headers: { 'User-Agent': MV_UA, Referer: MV_BASE + '/' } }, 7000).then(r => r.ok ? r.text() : '');
        const next = (page.match(/href="(https:\/\/[^"]*hubcloud\.php[^"]*)"/i) || [])[1];
        if (!next) return mvPixeldrain(page);
        const links = await mvTimed(next.replace(/&amp;/g, '&'), { headers: { 'User-Agent': MV_UA, Referer: url } }, 7000).then(r => r.ok ? r.text() : '');
        return mvPixeldrain(links);
    } catch (_) { return ''; }
}

async function getStreams(id, mediaType) {
    const tmdb = String(id || '').replace(/^tmdb:/, '');
    if (mediaType !== 'movie' || !/^\d+$/.test(tmdb)) return [];
    try {
        const metaRes = await mvTimed('https://api.themoviedb.org/3/movie/' + tmdb + '?api_key=' + MV_TMDB_KEY, { headers: { Accept: 'application/json' } }, 8000);
        const meta = metaRes.ok ? await metaRes.json() : null;
        if (!meta || !meta.title) return [];
        const year = String(meta.release_date || '').slice(0, 4);
        const wanted = [mvNorm(meta.title), mvNorm(meta.original_title)].filter(Boolean);
        const query = meta.title.replace(/[:\-–]/g, ' ').replace(/\s+/g, ' ').trim();
        let html = await mvText(MV_BASE + '/search.php?q=' + encodeURIComponent(query), 9000);
        // Site titles are sometimes stylised ("Lökah Chàpter 1"): retry with the first word.
        const first = (query.split(' ').filter(w => w.length >= 4)[0] || '');
        if ((!html || /No Result Found/i.test(html)) && first && first !== query) html = await mvText(MV_BASE + '/search.php?q=' + encodeURIComponent(first), 9000);
        if (!html || /No Result Found/i.test(html)) return [];
        // Result links: movie/<id>/<Title-Words>_<Year>_<Language>.xhtml
        const pages = [];
        const re = /href="\/?(movie\/\d+\/([^"_]+)_(\d{4})_([A-Za-z]+)\.xhtml)"/g;
        let m;
        while ((m = re.exec(html))) {
            const name = mvNorm(mvDecode(m[2]).replace(/-/g, ' '));
            if (m[3] !== year && Math.abs(Number(m[3]) - Number(year)) > 1) continue;
            if (!wanted.some(w => w === name || (name.indexOf(w) === 0 && w.length >= name.length * 0.6) || (w.indexOf(name) === 0 && name.length >= w.length * 0.6))) continue;
            if (!pages.some(p => p.path === m[1])) pages.push({ path: m[1], lang: m[4] });
        }
        if (!pages.length) return [];
        const out = [];
        await Promise.all(pages.slice(0, 2).map(async (page) => {
            const movieHtml = await mvText(MV_BASE + '/' + page.path, 8000);
            const releases = [];
            const rr = /href="(\/internal\/\d+\/\d+\/([^"]+)\.xhtml)"/g;
            let r;
            while ((r = rr.exec(movieHtml))) releases.push({ path: r[1], name: mvDecode(r[2]) });
            // Best releases first; skip the tiny 400 MB encodes when better ones exist.
            releases.forEach(x => { x.quality = mvQuality(x.name); });
            const rank = q => ({ '2160p': 5, '1080p': 4, '720p': 3, '480p': 2 }[q] || 1);
            releases.sort((a, b) => rank(b.quality) - rank(a.quality));
            // Untagged "HQ HDRip x264 700MB/400MB" encodes are SD (720x304 measured): only used when
            // a title has nothing better, and labelled 480p.
            const tagged = releases.filter(x => x.quality);
            const picked = tagged.length ? tagged.slice(0, 4) : releases.slice(0, 1);
            await Promise.all(picked.map(async (rel) => {
                const inner = await mvText(MV_BASE + rel.path, 8000).catch(() => '');
                let pd = mvPixeldrain(inner);
                // Older releases only link HubCloud: its page names the same file on pixeldrain.
                const hub = !pd && (inner.match(/https?:\/\/hubcloud\.[a-z]+\/(?:video|drive)\/[A-Za-z0-9]+/i) || [])[0];
                if (hub) pd = await mvHubcloud(hub);
                if (!pd) return;
                const info = await mvTimed('https://pixeldrain.dev/api/file/' + pd + '/info', { headers: { 'User-Agent': MV_UA } }, 6000).then(res => res.ok ? res.json() : null).catch(() => null);
                if (!info || info.success === false || info.availability) return;
                const fileName = String(info.name || rel.name).replace(/^www\.[^ ]+\s*-\s*#?/i, '');
                const quality = mvQuality(fileName) || rel.quality || '480p';
                const lang = MV_LANG[String(page.lang).toLowerCase()] || 'und';
                const size = info.size ? (info.size / 1073741824).toFixed(2) + ' GB' : '';
                out.push({
                    name: 'MalluMV ' + page.lang + ' ' + quality,
                    title: fileName + '\n' + [quality, /hevc|x265/i.test(fileName) ? 'HEVC' : 'x264', size, 'pixeldrain'].filter(Boolean).join(' · '),
                    url: 'https://pixeldrain.dev/api/file/' + pd,
                    quality,
                    type: /\.mp4$/i.test(fileName) ? 'mp4' : 'mkv',
                    headers: { 'User-Agent': MV_UA },
                    language: lang,
                    size: info.size || undefined,
                    behaviorHints: { morrowCheck: 'ok', seekable: true, filename: fileName }
                });
            }));
        }));
        const seen = {};
        return out.filter(s => !seen[s.url] && (seen[s.url] = 1));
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
