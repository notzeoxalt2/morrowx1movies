// Nxsha 1.0.0 (2026-12) — nxsha.space multi-server API (movies + TV, Hindi/English/South Indian audio).
// endpoint reference: https://github.com/Skywave22/Plugins-TJ (no license stated)
// Flow: /api/servers?q=<enc> lists the scrapers that carry the title, /api/sources?q=<enc> per scraper
// returns direct files. Both requests and replies are CryptoJS passphrase-AES ("Salted__") in base64url.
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

const CryptoJS = require('crypto-js');

const NX_SITE = 'https://nxsha.space';
const NX_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
let nxPass = '38c8cd65d781936f4b9fe1fd985234fd7335699855051abf76ea3493bcfc0120';
let nxPassCheckedAt = 0;

const NX_LABELS = {
    castle: 'CastVid', 'rive-citadel': 'Citadel', awsind: 'AwsPly', nitro: 'Nitro', bdxs: 'MultiBlue',
    'rive-primevids': 'PrimeVids', 'rive-flowcast': 'River', 'rive-quasar': 'Kutti', mhbox: 'MhPly',
    'rive-guru': 'Guru', 'rive-hindicast': 'HindiCast', watchout: 'MultiBill', mbox: 'MbPly', vidking: 'Vip4K', k4khdhub: '4KHDHub', moviesdrive: 'MoviesDrive', streamflix: 'StreamFlix'
};
const NX_LANGS = [
    ['hi', /\bhindi\b|\bhin\b/i], ['ta', /\btamil\b|\btam\b/i], ['te', /\btelugu\b|\btel\b/i],
    ['ml', /\bmalayalam\b|\bmal\b/i], ['bn', /\bbengali\b|\bbangla\b/i], ['ur', /\burdu\b/i], ['en', /\benglish\b|\beng\b/i]
];

const NX_SOFT_DEADLINE_MS = 3500;
const NX_HARD_DEADLINE_MS = 4800;
const NX_QUIET_MS = 2500;
const nxSleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function nxFetch(url, options, timeoutMs) {
    let timer;
    try {
        return await Promise.race([
            fetch(url, options),
            new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('timeout')), timeoutMs || 9000); })
        ]);
    } finally { if (timer !== undefined) clearTimeout(timer); }
}

function toB64Url(b64) { return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
function fromB64Url(s) { let b = String(s).replace(/-/g, '+').replace(/_/g, '/'); while (b.length % 4) b += '='; return b; }

function nxEncode(obj) {
    const payload = JSON.stringify(Object.assign({}, obj, { _req_ts: Date.now(), _req_salt: Math.random().toString(36).slice(2, 10) }));
    return toB64Url(CryptoJS.AES.encrypt(payload, nxPass).toString());
}

function nxDecode(hash, pass) {
    try {
        const text = CryptoJS.AES.decrypt(fromB64Url(hash), pass || nxPass).toString(CryptoJS.enc.Utf8);
        return text ? JSON.parse(text) : null;
    } catch (_) { return null; }
}

// The site rotates its passphrase now and then; it lives in the Next.js chunks as a 64-hex string.
async function nxRefreshPass(sample) {
    if (Date.now() - nxPassCheckedAt < 10 * 60 * 1000) return false;
    nxPassCheckedAt = Date.now();
    const headers = { 'User-Agent': NX_UA, Referer: NX_SITE + '/' };
    try {
        const page = await (await nxFetch(NX_SITE + '/embed/movie/27205', { headers }, 8000)).text();
        const chunks = Array.from(new Set((page.match(/\/_next\/static\/chunks\/[A-Za-z0-9_.\-\/]+\.js/g) || []))).slice(0, 24);
        const bodies = await Promise.all(chunks.map(c => nxFetch(NX_SITE + c, { headers }, 7000).then(r => r.text()).catch(() => '')));
        const keys = new Set();
        bodies.forEach(b => (b.match(/"[0-9a-f]{64}"/g) || []).forEach(k => keys.add(k.slice(1, -1))));
        for (const key of keys) {
            if (key !== nxPass && nxDecode(sample, key)) { nxPass = key; return true; }
        }
    } catch (_) {}
    return false;
}

async function nxApi(path, params) {
    const url = NX_SITE + '/api/' + path + '?q=' + encodeURIComponent(nxEncode(params));
    const res = await nxFetch(url, { headers: { 'User-Agent': NX_UA, Referer: NX_SITE + '/', Accept: 'application/json' } }, 9000);
    if (!res.ok) return null;
    const body = await res.json();
    if (!body || !body._hash) return null;
    let out = nxDecode(body._hash);
    if (!out && await nxRefreshPass(body._hash)) out = nxDecode(body._hash);
    return out;
}

function nxLang(label) {
    for (const [code, re] of NX_LANGS) if (re.test(label)) return code;
    return '';
}

function nxQuality(label) {
    const m = String(label || '').match(/\b(2160p|4k|1440p|1080p|720p|480p|360p)\b/i);
    if (!m) return 'Auto';
    return /4k/i.test(m[1]) ? '2160p' : m[1].toLowerCase();
}

function nxExpired(u) {
    const m = /[?&]expire=(\d{10,13})/.exec(u);
    if (!m) return false;
    let t = Number(m[1]); if (t < 1e12) t *= 1000;
    return t < Date.now() + 60000;
}

async function nxCheck(stream) {
    try {
        const h = Object.assign({}, stream.headers, { Range: 'bytes=0-1023' });
        const r = await nxFetch(stream.url, { headers: h, timeoutMs: 4000 }, 4000);
        if (r.status !== 200 && r.status !== 206) return false;
        const text = (await r.text()).replace(/^﻿/, '').trimStart().slice(0, 300);
        if (/^<(!doctype|html|head|body)/i.test(text)) return false;
        return true;
    } catch (_) { return false; }
}

async function getStreams(tmdbId, mediaType, season, episode) {
    const type = mediaType === 'movie' ? 'movie' : (mediaType === 'tv' || mediaType === 'series') ? 'tv' : null;
    const id = String(tmdbId || '').replace(/^tmdb:/, '');
    if (!type || !/^\d+$/.test(id)) return [];
    const s = type === 'tv' ? Number(season) : 0;
    const e = type === 'tv' ? Number(episode) : 0;
    if (type === 'tv' && (!(s > 0) || !(e > 0))) return [];
    const base = { tmdbId: id, imdb_id: '', type, season: s, episode: e };
    const started = Date.now();
    try {
        const listed = await nxApi('servers', base);
        const servers = (listed && listed.servers || []).filter(x => x && x.scraper && x.status !== 'offline' && x.isDisable !== true);
        if (!servers.length) return [];
        // Speed (2026-12): a few scrapers never answer (they hang until the request times out),
        // so each scraper's links are checked the moment its answer arrives, and the provider
        // returns once everything is checked or at NX_SOFT_DEADLINE_MS with the links verified so far.
        const seen = new Set();
        const candidates = [];
        const checks = [];
        const addGroup = (scraper, sources, srvIndex) => { for (const src of sources) {
            // Some file hosts return names with raw spaces/brackets; players need them escaped.
            const url = String(src && (src.url || src.file) || '').replace(/ /g, '%20').replace(/\[/g, '%5B').replace(/\]/g, '%5D');
            if (/vietsub|thuyết minh|lồng tiếng/i.test(String(src.label || ''))) continue; // Vietnamese hard-subbed/dubbed mirrors
            if (!url || !/^https?:\/\//i.test(url) || src.isEmbed === true || /embed/i.test(String(src.type || ''))) continue;
            if (nxExpired(url) || /\/file\/[A-Za-z0-9]+\/?$/.test(url.split('?')[0])) continue;
            const key = url.split('?')[0];
            if (seen.has(key)) continue;
            seen.add(key);
            const label = String(src.label || src.quality || '').replace(/\s+/g, ' ').trim();
            const headers = { 'User-Agent': NX_UA, Referer: NX_SITE + '/' };
            if (src.headers && typeof src.headers === 'object') for (const k in src.headers) if (src.headers[k]) headers[k] = String(src.headers[k]);
            const lang = nxLang(label);
            const quality = nxQuality(src.quality || label);
            const isHls = /\.m3u8(\?|$)/i.test(url) || /hls/i.test(String(src.type || ''));
            const subtitles = (Array.isArray(src.subtitles || src.tracks) ? (src.subtitles || src.tracks) : [])
                .map(t => ({ url: t.url || t.file, language: t.lang || t.language || 'und', name: t.label || t.name || 'Subtitle' }))
                .filter(t => /^https?:\/\//i.test(String(t.url || '')));
            if (candidates.length >= 30) return;
            const c = {
                name: 'Nxsha · ' + (NX_LABELS[scraper] || scraper) + (lang ? ' · ' + ({ hi: 'Hindi', ta: 'Tamil', te: 'Telugu', ml: 'Malayalam', bn: 'Bengali', ur: 'Urdu', en: 'English' }[lang]) : ''),
                title: (label || scraper) + (quality === '2160p' ? ' · 4K' : ''),
                url, quality, headers, type: isHls ? 'm3u8' : undefined,
                language: lang || 'und', provider: 'Nxsha', subtitles
            };
            c._srv = srvIndex;
            candidates.push(c);
            checks.push(nxCheck(c).then(ok => { c._ok = ok; }));
        } };
        const allDone = Promise.all(servers.map((sv, i) =>
            nxApi('sources', Object.assign({ ex_lang: true, provider: sv.scraper }, base))
                .then(r => addGroup(sv.scraper, (r && r.sources) || [], i))
                .catch(() => {})))
            .then(() => Promise.all(checks));
        // Past NX_QUIET_MS, stop as soon as every link found so far is checked (the scrapers
        // still silent by then are the ones that hang).
        const quiet = (async () => {
            while (Date.now() - started < NX_SOFT_DEADLINE_MS) {
                await nxSleep(250);
                if (Date.now() - started >= NX_QUIET_MS && candidates.length && candidates.every(c => c._ok !== undefined)) return;
            }
        })();
        await Promise.race([allDone, quiet]);
        // Nothing verified yet: give the slow ones until the hard deadline.
        if (!candidates.some(c => c._ok)) await Promise.race([allDone, nxSleep(Math.max(0, NX_HARD_DEADLINE_MS - (Date.now() - started)))]);
        const order = { '2160p': 0, '1440p': 1, '1080p': 2, '720p': 3, Auto: 4, '480p': 5, '360p': 6 };
        const live = candidates.filter(c => c._ok === true);
        live.sort((a, b) => ((order[a.quality] ?? 9) - (order[b.quality] ?? 9)) || (a._srv - b._srv));
        live.forEach(c => { delete c._ok; delete c._srv; });
        return live;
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
