// BollyZone (bollyzone.to) — Indian TV serials & daily dramas (ToroFlix theme).
// Built 2026-12 for Morrow (QuickJS provider runtime). Fills the daily-serial gap that
// movie-oriented desi providers miss.
//
// Episodes are date-based posts: /series/<serial>-<2nd-december-2026>-watch-online-episode/.
// We map a TMDB season/episode to its air_date, build that slug (deriving the serial slug
// from the show's /category/ listing), then read the post's player options: each is a
// groundbanks.net/item.php?id= page that embeds flow.tvlogy.to/player/<id>. The tvlogy page
// hides a base64-wrapped, p,a,c,k,e,d-packed JWPlayer config whose decoded form holds a
// token-signed master.m3u8 on einsteinium.tvlogy.to. Only live playlists are returned.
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

const PROVIDER = 'BollyZone';
const SITE = 'https://www.bollyzone.to';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const TMDB_KEY_FALLBACK = '439c478a771f35c05022f9feabcca01c';
const REQUEST_TIMEOUT_MS = 10000;
const CHECK_TIMEOUT_MS = 7000;

function log(msg) { try { console.log('[' + PROVIDER + '] ' + msg); } catch (e) {} }

function httpFetch(url, options, timeoutMs) {
    const ms = timeoutMs || REQUEST_TIMEOUT_MS;
    let timer;
    const opts = Object.assign({ timeoutMs: ms }, options || {});
    opts.headers = Object.assign({ 'User-Agent': UA }, (options && options.headers) || {});
    return Promise.race([
        fetch(url, opts),
        new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('timeout ' + url)), ms + 500); })
    ]).finally(() => clearTimeout(timer));
}

async function getText(url, headers, timeoutMs) {
    try {
        const res = await httpFetch(url, { headers: headers || {} }, timeoutMs);
        if (!res || !res.ok) return '';
        return await res.text();
    } catch (e) { return ''; }
}

async function getJson(url, headers, timeoutMs) {
    try {
        const res = await httpFetch(url, { headers: Object.assign({ Accept: 'application/json' }, headers || {}) }, timeoutMs);
        if (!res || !res.ok) return null;
        return await res.json();
    } catch (e) { return null; }
}

async function headOk(url, headers, timeoutMs) {
    try {
        const res = await httpFetch(url, { method: 'GET', headers: Object.assign({ Range: 'bytes=0-1' }, headers || {}) }, timeoutMs || CHECK_TIMEOUT_MS);
        return !!(res && res.ok);
    } catch (e) { return false; }
}

function decodeHtml(s) {
    return String(s || '')
        .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
        .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
        .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#039;|&apos;/g, "'")
        .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ');
}

function stripTags(s) { return decodeHtml(String(s || '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim(); }

function absUrl(href, base) {
    try { return new URL(decodeHtml(href), base).toString(); } catch (e) { return ''; }
}

function b64decode(s) {
    try {
        let t = String(s || '').replace(/\s+/g, '');
        while (t.length % 4) t += '=';
        return atob(t);
    } catch (e) { return ''; }
}

function normSlug(s) {
    return decodeHtml(String(s || '')).toLowerCase()
        .replace(/&/g, ' and ').replace(/['’`]/g, '')
        .replace(/[^a-z0-9]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function parseQuality(s) {
    const t = String(s || '').toLowerCase();
    if (/2160p|\b4k\b|uhd/.test(t)) return '2160p';
    if (/1080p/.test(t)) return '1080p';
    if (/720p/.test(t)) return '720p';
    if (/480p/.test(t)) return '480p';
    return 'Unknown';
}

function pad2(n) { return String(n).padStart(2, '0'); }

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
function ordinal(d) {
    const n = Number(d);
    if (n % 100 >= 11 && n % 100 <= 13) return n + 'th';
    return n + ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th');
}
// 2026-05-18 -> "18th-may-2026"
function dateSlug(airDate) {
    const m = String(airDate || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return '';
    const year = m[1], mon = Number(m[2]), day = Number(m[3]);
    if (mon < 1 || mon > 12 || day < 1 || day > 31) return '';
    return ordinal(day) + '-' + MONTHS[mon - 1] + '-' + year;
}

async function getTmdbName(tmdbId) {
    const key = (typeof globalThis !== 'undefined' && typeof globalThis.TMDB_API_KEY === 'string' && globalThis.TMDB_API_KEY.trim()) || TMDB_KEY_FALLBACK;
    const data = await getJson('https://api.themoviedb.org/3/tv/' + encodeURIComponent(tmdbId) + '?api_key=' + key, {}, 8000);
    if (!data || !data.name) return null;
    return { name: data.name, originalName: data.original_name || '', year: data.first_air_date ? Number(String(data.first_air_date).slice(0, 4)) : 0 };
}

async function getEpisodeAirDate(tmdbId, season, episode) {
    const key = (typeof globalThis !== 'undefined' && typeof globalThis.TMDB_API_KEY === 'string' && globalThis.TMDB_API_KEY.trim()) || TMDB_KEY_FALLBACK;
    const data = await getJson('https://api.themoviedb.org/3/tv/' + encodeURIComponent(tmdbId) + '/season/' + season + '/episode/' + episode + '?api_key=' + key, {}, 8000);
    return data && data.air_date ? data.air_date : '';
}

async function checkPlaylist(url, headers) {
    try {
        const res = await httpFetch(url, { headers: headers || {} }, CHECK_TIMEOUT_MS);
        if (!res || !res.status) return 'unknown';
        if (!res.ok) return 'dead';
        const body = await res.text();
        return /#EXTM3U/.test(body) ? 'ok' : 'dead';
    } catch (e) { return 'unknown'; }
}

// Dean Edwards p,a,c,k,e,d unpacker.
function unpackPacked(src) {
    const m = String(src).match(/'([\s\S]*?)',\s*(\d+),\s*(\d+),\s*'([\s\S]*?)'\.split\('\|'\)/);
    if (!m) return '';
    const payload = m[1].replace(/\\'/g, "'").replace(/\\\\/g, '\\');
    const radix = Number(m[2]);
    const count = Number(m[3]);
    const words = m[4].split('|');
    const toBase = (n) => { let r = ''; while (n > 0) { const d = n % radix; r = (d > 35 ? String.fromCharCode(d + 29) : d.toString(36)) + r; n = Math.floor(n / radix); } return r || '0'; };
    const dict = {};
    for (let i = 0; i < count; i++) { const k = toBase(i); dict[k] = words[i] || k; }
    return payload.replace(/\b\w+\b/g, (w) => Object.prototype.hasOwnProperty.call(dict, w) ? dict[w] : w);
}

// flow.tvlogy.to/player/<id>: concatenated base64 "..."+"..." -> atob -> packed JWPlayer -> m3u8.
async function resolveTvlogy(embedUrl) {
    const html = await getText(embedUrl, { Referer: 'https://groundbanks.net/' }, REQUEST_TIMEOUT_MS);
    if (!html) return null;
    // Largest run of concatenated quoted base64 chunks.
    const runs = html.match(/("(?:[A-Za-z0-9+/=]{4,})"(?:\s*\+\s*)?)+/g) || [];
    runs.sort((a, b) => b.length - a.length);
    if (!runs.length) return null;
    const b64 = (runs[0].match(/"([^"]*)"/g) || []).map((s) => s.slice(1, -1)).join('');
    const decoded = b64decode(b64);
    const code = unpackPacked(decoded) || decoded;
    let m3u8 = (code.match(/https?:\/\/[^"'\\ ]+\.m3u8[^"'\\ ]*/) || [])[0] ||
        (code.match(/file\s*:\s*["']([^"']+\.m3u8[^"']*)["']/) || [])[1] || '';
    if (!m3u8) return null;
    let origin = 'https://flow.tvlogy.to';
    try { origin = new URL(embedUrl).origin; } catch (e) {}
    const headers = { Referer: origin + '/', 'User-Agent': UA };
    const subtitles = [];
    const tr = /file\s*:\s*["']([^"']+\.(?:vtt|srt)[^"']*)["']\s*,\s*label\s*:\s*["']([^"']*)["']/gi;
    let s;
    while ((s = tr.exec(code)) !== null) {
        const u = absUrl(s[1], origin);
        if (/^https?:/.test(u)) subtitles.push({ url: u, language: (s[2] || 'und').slice(0, 2).toLowerCase(), name: s[2] || 'Subtitle', headers });
    }
    return { url: m3u8, headers, subtitles };
}

// groundbanks.net/item.php?id= -> static <iframe src=flow.tvlogy.to/player/..>.
async function resolveGroundbanks(url) {
    const html = await getText(url, { Referer: SITE + '/' }, CHECK_TIMEOUT_MS);
    if (!html) return null;
    const iframe = (html.match(/<iframe[^>]+src=['"]([^'"]+)['"]/i) || [])[1];
    if (!iframe) return null;
    const embed = absUrl(iframe, url);
    if (/tvlogy\.to\/player\//i.test(embed)) return resolveTvlogy(embed);
    return null;
}

// Find the show's /category/<slug>/ by scanning the serials index, then take the
// /series/<serial>-... slug prefix used for episode posts.
async function findSeriesSlug(name, originalName) {
    const wanted = [normSlug(name), normSlug(originalName)].filter(Boolean);
    const idx = await getText(SITE + '/hindi-tv-serials-index/', { Referer: SITE + '/' });
    const cats = [];
    const re = /href="https:\/\/www\.bollyzone\.to\/category\/([a-z0-9-]+)\/"/gi;
    let m;
    const seen = {};
    while ((m = re.exec(idx)) !== null) { if (!seen[m[1]]) { seen[m[1]] = true; cats.push(m[1]); } }
    // Best category: slug words equal the show name, or one is a prefix of the other.
    let best = null;
    for (const c of cats) {
        const cs = normSlug(c);
        for (const w of wanted) {
            if (!w) continue;
            let score = 0;
            if (cs === w) score = 100;
            else if (cs.indexOf(w) === 0 || w.indexOf(cs) === 0) score = 60 - Math.abs(cs.length - w.length);
            if (score > 0 && (!best || score > best.score)) best = { cat: c, score };
        }
    }
    if (!best) return null;
    // Pull an episode link off the category page to learn the /series/ slug prefix.
    const catHtml = await getText(SITE + '/category/' + best.cat + '/', { Referer: SITE + '/' });
    const ep = (catHtml.match(/https:\/\/www\.bollyzone\.to\/series\/([a-z0-9-]+)-\d{1,2}(?:st|nd|rd|th)-[a-z]+-\d{4}-watch-online-episode/i) || [])[1];
    return ep || null;
}

async function getStreams(tmdbId, mediaType, season, episode) {
    if (mediaType !== 'tv' && mediaType !== 'series') return [];
    try {
        const meta = await getTmdbName(tmdbId);
        if (!meta) return [];
        const airDate = await getEpisodeAirDate(tmdbId, season, episode);
        if (!airDate) { log('no TMDB air_date for S' + season + 'E' + episode); return []; }
        const ds = dateSlug(airDate);
        if (!ds) return [];
        // Candidate /series/ slug prefixes to try without scanning the index first.
        const guesses = [];
        [meta.name, meta.originalName].forEach((n) => {
            const s = normSlug(n).replace(/\s+/g, '-');
            if (s && guesses.indexOf(s) < 0) guesses.push(s);
            const s2 = s.replace(/a$/, 'aa'); // Anupama -> Anupamaa
            if (s2 && guesses.indexOf(s2) < 0) guesses.push(s2);
        });
        let postUrl = '';
        for (const g of guesses) {
            const url = SITE + '/series/' + g + '-' + ds + '-watch-online-episode/';
            if (await headOk(url, { Referer: SITE + '/' })) { postUrl = url; break; }
        }
        if (!postUrl) {
            const slug = await findSeriesSlug(meta.name, meta.originalName);
            if (slug) {
                const url = SITE + '/series/' + slug + '-' + ds + '-watch-online-episode/';
                if (await headOk(url, { Referer: SITE + '/' })) postUrl = url;
            }
        }
        if (!postUrl) { log('no episode post for ' + meta.name + ' ' + ds); return []; }
        log('episode post ' + postUrl);
        const html = await getText(postUrl, { Referer: SITE + '/' });
        const title = stripTags((html.match(/<title>([^<]*)<\/title>/i) || [])[1] || '') || (meta.name + ' ' + ds);
        const ids = [];
        const re = /https:\/\/groundbanks\.net\/item\.php\?id=\d+/gi;
        let m;
        while ((m = re.exec(html)) !== null) if (ids.indexOf(m[0]) < 0) ids.push(m[0]);
        if (!ids.length) { log('no player options'); return []; }
        const resolved = await Promise.all(ids.slice(0, 5).map(resolveGroundbanks));
        const cands = resolved.filter((r) => r && r.url);
        const seen = {};
        const uniq = cands.filter((c) => !seen[c.url] && (seen[c.url] = true));
        const checks = await Promise.all(uniq.map((c) => checkPlaylist(c.url, c.headers)));
        const out = [];
        uniq.forEach((c, i) => {
            if (checks[i] === 'dead') return;
            const quality = parseQuality(c.url + ' ' + title);
            out.push({
                name: PROVIDER + ' | ' + (quality !== 'Unknown' ? quality : 'Auto') + ' | tvlogy',
                title: [title, ['S' + season + ' E' + episode, airDate, checks[i] === 'ok' ? '✅ checked' : '⚠️ unverified'].filter(Boolean).join(' | ')].join('\n'),
                url: c.url,
                type: 'm3u8',
                quality: quality !== 'Unknown' ? quality : 'Auto',
                language: 'hi',
                provider: PROVIDER,
                headers: c.headers,
                subtitles: c.subtitles && c.subtitles.length ? c.subtitles : undefined
            });
        });
        log('links: ' + out.length + ' of ' + uniq.length);
        return out;
    } catch (e) {
        log('error ' + e.message);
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
