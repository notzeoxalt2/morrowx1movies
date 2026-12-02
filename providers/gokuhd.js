// GokuHD (gokuhd.my) — Hindi-dubbed anime series & movies (WordPress).
// Built 2026-12 for Morrow (QuickJS provider runtime).
//
// The on-site search is WAF-blocked (403), so posts are discovered through the
// post-sitemaps. A post groups downloads under headings like
// "Download <Title> S01 {Hindi-English-Japanese} 1080p ...", each followed by
// nexdrive.beer/<id>/ mirror pages. A nexdrive page lists per-episode
// fastdl.beer/embed.php?download=<id> links; that embed page holds
//   var reurl = "https://fastdl.beer/dl.php?link=<video-downloads.googleusercontent.com ..>"
// i.e. a Google-Direct MP4. We return those files after a liveness check.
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

const PROVIDER = 'GokuHD';
const SITE = 'https://gokuhd.my';
const SITEMAPS = [SITE + '/post-sitemap1.xml', SITE + '/post-sitemap2.xml', SITE + '/post-sitemap3.xml'];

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

function decodeHtml(s) {
    return String(s || '')
        .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
        .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
        .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#039;|&apos;/g, "'")
        .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ');
}

function stripTags(s) { return decodeHtml(String(s || '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim(); }

function normTitle(s) {
    return decodeHtml(String(s || '')).toLowerCase()
        .replace(/&/g, ' and ').replace(/['’`]/g, '')
        .replace(/[^a-z0-9]+/g, ' ').replace(/\s+/g, ' ').trim();
}

// Strip the trailing release metadata from a GokuHD post slug to recover the show title.
function slugTitle(slug) {
    let s = String(slug || '').toLowerCase();
    s = s.replace(/-(season|s\d|hindi|dual|multi|movie|web-dl|webdl|web|bluray|blu-ray|blu|hdrip|dubbed|uncut|complete|10bit|x264|x265|hevc|\d{3,4}p|part).*$/, '');
    return normTitle(s.replace(/-/g, ' '));
}

function titleMatches(wanted, candidate) {
    const w = normTitle(wanted).replace(/^the /, '');
    const c = String(candidate || '').replace(/^the /, '');
    if (!w || !c) return false;
    return c === w || c.indexOf(w + ' ') === 0 || w.indexOf(c + ' ') === 0;
}

function parseQuality(s) {
    const t = String(s || '').toLowerCase();
    if (/2160p|\b4k\b|uhd/.test(t)) return '2160p';
    if (/1080p/.test(t)) return '1080p';
    if (/720p/.test(t)) return '720p';
    if (/480p/.test(t)) return '480p';
    return 'Unknown';
}

function qualityRank(q) { return { '2160p': 5, '1080p': 4, '720p': 3, '480p': 2, '360p': 1 }[q] || 0; }

function pad2(n) { return String(n).padStart(2, '0'); }

async function checkLink(url, headers) {
    try {
        const res = await httpFetch(url, { headers: Object.assign({ Range: 'bytes=0-1' }, headers || {}) }, CHECK_TIMEOUT_MS);
        if (!res || !(res.status === 200 || res.status === 206)) return 'dead';
        const ct = String((res.headers && res.headers.get && res.headers.get('content-type')) || '').toLowerCase();
        if (/text\/|json|html/.test(ct)) return 'dead';
        return 'ok';
    } catch (e) { return 'unknown'; }
}

async function tmdbTitle(tmdbId, type) {
    const key = (typeof globalThis !== 'undefined' && typeof globalThis.TMDB_API_KEY === 'string' && globalThis.TMDB_API_KEY.trim()) || TMDB_KEY_FALLBACK;
    const kind = type === 'movie' ? 'movie' : 'tv';
    const data = await getJson('https://api.themoviedb.org/3/' + kind + '/' + encodeURIComponent(tmdbId) + '?api_key=' + key, {}, 8000);
    if (!data) return [];
    const names = [data.title, data.name, data.original_title, data.original_name].filter(Boolean);
    return names;
}

// All post slugs from the three sitemaps -> [{url, title}].
async function allPosts() {
    const pages = await Promise.all(SITEMAPS.map((u) => getText(u, { Referer: SITE + '/' }, REQUEST_TIMEOUT_MS)));
    const out = [];
    const seen = {};
    pages.forEach((xml) => {
        const re = /<loc>(https:\/\/gokuhd\.my\/([a-z0-9-]{3,})\/)<\/loc>/gi;
        let m;
        while ((m = re.exec(xml)) !== null) {
            if (seen[m[1]]) continue;
            seen[m[1]] = true;
            out.push({ url: m[1], slug: m[2], title: slugTitle(m[2]) });
        }
    });
    return out;
}

// fastdl.beer/embed.php?download=ID -> the Google-Direct MP4 from `var reurl=".../dl.php?link=<google>"`.
async function resolveFastdl(url) {
    const html = await getText(url, { Referer: 'https://nexdrive.beer/' }, CHECK_TIMEOUT_MS);
    if (!html) return '';
    const m = html.match(/reurl\s*=\s*"https?:\/\/[^"]*?[?&]link=(https?:\/\/[^"&]+)"/i) ||
        html.match(/(https?:\/\/video-downloads\.googleusercontent\.com\/[^"'\\ ]+)/i);
    if (!m) return '';
    let direct = m[1];
    try { direct = decodeURIComponent(direct); } catch (e) {}
    return /^https?:\/\//.test(direct) ? direct : '';
}

// nexdrive page: for series, "-:Episodes: N:-" markers precede each episode's fastdl link(s);
// for movies there are no markers and the page holds the single G-Direct link.
function nexdriveEntries(html) {
    const tokens = [];
    const re = /(-:\s*Episodes?\s*:?\s*(\d+)\s*:-)|href="(https:\/\/fastdl\.beer\/embed\.php\?download=[^"]+)"/gi;
    let m;
    let current = 0;
    const map = {}; // episode -> [fastdl urls]
    const movie = [];
    while ((m = re.exec(html)) !== null) {
        if (m[2]) { current = Number(m[2]); if (!map[current]) map[current] = []; }
        else if (m[3]) { const u = decodeHtml(m[3]); if (current) map[current].push(u); else movie.push(u); }
    }
    return { map, movie };
}

async function episodeStreams(nexUrl, episode, label, referer) {
    const html = await getText(nexUrl, { Referer: referer }, REQUEST_TIMEOUT_MS);
    if (!html) return [];
    const { map, movie } = nexdriveEntries(html);
    let fastdls = episode ? (map[Number(episode)] || []) : [];
    if (!episode) fastdls = movie.concat([].concat.apply([], Object.values(map)));
    fastdls = fastdls.slice(0, 2); // Source mirrors of the same file
    const links = await Promise.all(fastdls.map(resolveFastdl));
    return links.filter((u) => /^https?:\/\//.test(u)).map((u) => ({ url: u, label }));
}

function headingEntries(html) {
    const out = [];
    const re = /<h[2-5][^>]*>([\s\S]*?)<\/h[2-5]>([\s\S]*?)(?=<h[2-5]|$)/gi;
    let m;
    while ((m = re.exec(html)) !== null) {
        const label = stripTags(m[1]);
        if (!/\d{3,4}p|x26[45]|\bweb|blu|hdrip/i.test(label)) continue;
        const nex = [];
        const nre = /href="(https:\/\/nexdrive\.[a-z]+\/[^"]+)"/gi;
        let n;
        while ((n = nre.exec(m[2])) !== null) nex.push(decodeHtml(n[1]));
        if (nex.length) out.push({ label, nex });
    }
    return out;
}

async function getStreams(tmdbId, mediaType, season, episode) {
    const isAnime = mediaType === 'anime';
    const isTv = isAnime || mediaType === 'tv' || mediaType === 'series';
    if (!isTv && mediaType !== 'movie') return [];
    try {
        // Candidate titles to match against sitemap slugs.
        let names = [];
        if (isAnime) {
            const ctx = (typeof globalThis !== 'undefined' && globalThis.MORROW_MEDIA_CONTEXT) || {};
            names = [ctx.animeTitle].concat(ctx.animeTitleAliases || []).filter(Boolean);
            if (ctx.animeEpisode) episode = ctx.animeEpisode;
            if (ctx.animeSeason) season = ctx.animeSeason;
        }
        if (!names.length) names = await tmdbTitle(tmdbId, isTv ? 'tv' : 'movie');
        names = names.filter(Boolean);
        if (!names.length) return [];
        const posts = await allPosts();
        let post = null;
        for (const n of names) {
            post = posts.find((p) => titleMatches(n, p.title));
            if (post) break;
        }
        if (!post) { log('no match for ' + names.join(' / ')); return []; }
        log('post ' + post.url);
        const html = await getText(post.url, { Referer: SITE + '/' });
        if (!html) return [];
        let headings = headingEntries(html);
        if (isTv) {
            const seasonRe = new RegExp('\\bs0*' + Number(season) + '\\b|season\\s*0*' + Number(season) + '\\b', 'i');
            const seasoned = headings.filter((h) => seasonRe.test(h.label));
            if (seasoned.length) headings = seasoned;
        }
        // Prefer higher quality first, take up to 2 quality tiers.
        headings.sort((a, b) => qualityRank(parseQuality(b.label)) - qualityRank(parseQuality(a.label)));
        headings = headings.slice(0, 2);
        const groups = await Promise.all(headings.map((h) => episodeStreams(h.nex[0], isTv ? Number(episode) : 0, h.label, post.url)));
        const cands = [].concat.apply([], groups);
        const seen = {};
        const uniq = cands.filter((c) => !seen[c.url] && (seen[c.url] = true));
        const checks = await Promise.all(uniq.map((c) => checkLink(c.url, {})));
        const out = [];
        uniq.forEach((c, i) => {
            if (checks[i] === 'dead') return;
            const quality = parseQuality(c.label);
            const epTag = isTv ? ' S' + pad2(season) + 'E' + pad2(episode) : '';
            out.push({
                name: PROVIDER + ' | ' + (quality !== 'Unknown' ? quality : 'Auto') + ' | G-Direct',
                title: [stripTags(c.label).replace(/^Download\s+/i, '') + epTag, [quality !== 'Unknown' ? quality : '', checks[i] === 'ok' ? '✅ checked' : '⚠️ unverified', 'Google Direct'].filter(Boolean).join(' | ')].join('\n'),
                url: c.url,
                type: 'mp4',
                quality: quality !== 'Unknown' ? quality : 'Auto',
                language: /hindi/i.test(c.label) ? 'hi' : undefined,
                provider: PROVIDER,
                headers: { 'User-Agent': UA }
            });
        });
        out.sort((a, b) => qualityRank(b.quality) - qualityRank(a.quality));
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
