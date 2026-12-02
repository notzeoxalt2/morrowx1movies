// VidBolt 1.0.0 (2026-12) — vidbolt.pro TMDB embed player.
// The embed page lists its servers; /api/resolve?only=<server> returns that server's
// sources (HLS or MP4, per-language) and subtitle tracks as plain JSON.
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

const VB_SITE = 'https://vidbolt.pro';
const VB_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const VB_FALLBACK_SERVERS = [
    { id: 'orion', name: 'Orion' }, { id: 'callisto', name: 'Callisto' }, { id: 'luna', name: 'Luna' },
    { id: 'quantum', name: 'Quantum' }, { id: 'vega', name: 'Vega' }, { id: 'dracula', name: 'Dracula' }
];

async function vbFetch(url, options, timeoutMs) {
    let timer;
    try {
        return await Promise.race([
            fetch(url, Object.assign({ timeoutMs: timeoutMs || 10000 }, options || {})),
            new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('VidBolt request timed out')), timeoutMs || 10000); })
        ]);
    } finally { if (timer !== undefined) clearTimeout(timer); }
}

function vbEmbedPath(type, id, season, episode) {
    return type === 'movie' ? '/embed/movie/' + id : '/embed/tv/' + id + '/' + season + '/' + episode;
}

// Read the title and server list the embed page bakes into window.__VB__.
async function vbPageInfo(embedUrl) {
    try {
        const response = await vbFetch(embedUrl, { headers: { 'User-Agent': VB_UA } }, 3500);
        if (!response.ok) return null;
        const html = await response.text();
        const match = html.match(/window\.__VB__\s*=\s*(\{[\s\S]*?\});\s*var q=/);
        if (!match) return null;
        const info = JSON.parse(match[1]);
        const servers = (Array.isArray(info.servers) ? info.servers : []).filter(s => s && /^[a-z0-9_-]{2,24}$/i.test(String(s.id || '')));
        return { name: String(info.name || ''), sub: String(info.sub || ''), servers };
    } catch (_) { return null; }
}

// HLS liveness: master -> first variant -> first segment. A segment that answers with an
// HTML/JSON error page or an image (disguised media a native player can't read) counts as dead.
async function vbHlsAlive(url, headers) {
    let response = await vbFetch(url, { headers }, 7000);
    if (!response.ok) return false;
    let base = response.url || url;
    let text = (await response.text()).replace(/^﻿/, '').trimStart();
    if (!text.startsWith('#EXTM3U')) return false;
    const firstUri = (body) => {
        const lines = body.split(/\r?\n/).map(l => l.trim());
        for (let i = 0; i < lines.length; i++) {
            if (lines[i].startsWith('#EXT-X-STREAM-INF')) {
                for (let j = i + 1; j < lines.length; j++) if (lines[j] && !lines[j].startsWith('#')) return { variant: true, uri: lines[j] };
            }
        }
        const seg = lines.find(l => l && !l.startsWith('#'));
        return seg ? { variant: false, uri: seg } : null;
    };
    let next = firstUri(text);
    if (next && next.variant) {
        const variantUrl = new URL(next.uri, base).href;
        response = await vbFetch(variantUrl, { headers }, 7000);
        if (!response.ok) return false;
        base = response.url || variantUrl;
        text = (await response.text()).replace(/^﻿/, '').trimStart();
        if (!text.startsWith('#EXTM3U')) return false;
        next = firstUri(text);
    }
    if (!next) return false;
    let segment;
    try {
        segment = await vbFetch(new URL(next.uri, base).href, { headers: Object.assign({ Range: 'bytes=0-1023' }, headers) }, 6000);
    } catch (_) {
        return false;
    }
    if (segment.status !== 200 && segment.status !== 206) return false;
    const type = String(segment.headers.get('content-type') || '').toLowerCase();
    if (!/text|json|^image\//.test(type)) return true;
    // Some CDNs label TS segments text/html; judge by the first bytes instead of the label.
    const head = (await segment.text()).slice(0, 16);
    return !/^\s*[<{\[]/.test(head) && !/^�PNG|^PNG|^GIF8|JFIF/.test(head);
}

// Drop dead links: HLS must answer with a playlist, MP4 with media bytes.
async function vbAlive(source, headers) {
    try {
        if (source.kind === 'mp4') {
            const response = await vbFetch(source.url, { headers: Object.assign({ Range: 'bytes=0-1' }, headers) }, 8000);
            const type = String(response.headers.get('content-type') || '').toLowerCase();
            return (response.status === 206 || response.status === 200) && !/text\/html|json/.test(type);
        }
        return await vbHlsAlive(source.url, headers);
    } catch (_) { return false; }
}

// The resolve API rate-limits bursts (HTTP 429 + Retry-After): retry once after the pause.
async function vbResolve(url, headers) {
    for (let attempt = 0; attempt < 2; attempt++) {
        const response = await vbFetch(url, { headers }, Math.min(3500, Math.max(800, __msLeft(4000))));
        if (response.status === 429 && attempt === 0 && __msLeft(3000) > 1000) {
            const wait = Math.min(Math.max(Number(response.headers.get('retry-after')) || 1, 0.5), 1);
            await new Promise(resolve => setTimeout(resolve, wait * 1000));
            continue;
        }
        if (!response.ok) return null;
        return response.json();
    }
    return null;
}

// Run tasks with a small concurrency cap so one title doesn't trip the limiter.
async function vbPool(items, limit, worker) {
    const results = new Array(items.length);
    let next = 0;
    async function lane() {
        while (next < items.length) {
            const index = next++;
            results[index] = await worker(items[index]);
        }
    }
    await Promise.all(Array.from({ length: Math.min(limit, items.length) }, lane));
    return results;
}

function vbQualityRank(quality) {
    const n = parseInt(String(quality || ''), 10);
    return Number.isFinite(n) ? n : 0;
}

async function getStreams(tmdbId, mediaType, season, episode) {
    const type = mediaType === 'movie' ? 'movie' : (mediaType === 'tv' || mediaType === 'series') ? 'tv' : null;
    const id = String(tmdbId || '').replace(/^tmdb:/, '');
    if (!type || !/^\d+$/.test(id)) return [];
    season = Number(season); episode = Number(episode);
    if (type === 'tv' && (!Number.isInteger(season) || season < 1 || !Number.isInteger(episode) || episode < 1)) return [];

    const embedUrl = VB_SITE + vbEmbedPath(type, id, season, episode);
    // The resolve API is behind a Cloudflare rule that wants the embed page as Referer.
    const apiHeaders = { 'User-Agent': VB_UA, Referer: embedUrl, Accept: 'application/json' };
    const mediaHeaders = { 'User-Agent': VB_UA, Referer: VB_SITE + '/', Origin: VB_SITE };
    const query = 'type=' + type + '&id=' + id + (type === 'tv' ? '&season=' + season + '&episode=' + episode : '');

    const page = await vbPageInfo(embedUrl);
    const servers = page && page.servers.length ? page.servers : VB_FALLBACK_SERVERS;
    const label = page && page.name ? page.name + (type === 'tv' ? ' S' + season + 'E' + episode : (page.sub ? ' (' + page.sub + ')' : '')) : '';

    // Speed (2026-12): servers that would start after 2.8 s are skipped, and link checks still
    // running 3.3 s after the request started keep their link (unverified).
    const perServer = await vbPool(servers, 4, async server => {
        try {
            if (__msLeft(2800) <= 0) return [];
            const body = await vbResolve(VB_SITE + '/api/resolve?' + query + '&only=' + encodeURIComponent(server.id), apiHeaders);
            const stream = body && body.stream;
            if (!stream || String(stream.server || '').toLowerCase() !== String(server.id).toLowerCase()) return [];
            const subtitles = (Array.isArray(stream.subtitles) ? stream.subtitles : [])
                .filter(t => t && /^https?:\/\//i.test(String(t.url || '')))
                .map(t => ({ url: t.url, language: t.lang || t.label || 'und', name: t.label || t.lang || 'Subtitle' }));
            const sources = (Array.isArray(stream.sources) ? stream.sources : [])
                .filter(s => s && /^https?:\/\//i.test(String(s.url || '')));
            const checked = await Promise.all(sources.map(async source => (await __msBy(vbAlive(source, mediaHeaders), Math.min(3300, Date.now() - __msStart + 700), true)) ? source : null));
            return checked.filter(Boolean).map(source => {
                const quality = /^\d{3,4}p$/i.test(String(source.quality || '')) ? source.quality : 'Auto';
                const language = source.language ? String(source.language) : '';
                const tags = [quality, language, source.hevc ? 'HEVC' : '', source.kind === 'mp4' ? 'MP4' : 'HLS'].filter(Boolean).join(' · ');
                return {
                    name: 'VidBolt · ' + (server.name || server.id),
                    title: (label ? label + ' · ' : '') + tags,
                    url: source.url,
                    quality,
                    type: source.kind === 'mp4' ? 'mp4' : 'm3u8',
                    language: language || undefined,
                    headers: mediaHeaders,
                    subtitles,
                    provider: 'VidBolt'
                };
            });
        } catch (_) { return []; }
    });

    // Keep server order, best quality first inside each server.
    return perServer.map(list => list.sort((a, b) => vbQualityRank(b.quality) - vbQualityRank(a.quality)))
        .reduce((all, list) => all.concat(list), []);
}

module.exports = { getStreams };

// --- Morrow: speed budget (shared snippet, keep identical across providers) ---
// Each request starts a clock; slow steps are cut at a deadline measured from that start
// (a link check still running then counts as "unverified" instead of holding the answer back).
var __msStart = Date.now();
function __msLeft(ms) { return Math.max(0, ms - (Date.now() - __msStart)); }
function __msSleep(ms) { return new Promise(function (resolve) { setTimeout(resolve, Math.max(0, ms)); }); }
function __msBy(promise, deadlineMs, fallback) {
  var timer;
  return Promise.race([
    Promise.resolve(promise),
    new Promise(function (resolve) { timer = setTimeout(function () { resolve(fallback); }, Math.max(300, __msLeft(deadlineMs))); })
  ]).then(function (value) { clearTimeout(timer); return value; });
}
(function () {
  if (typeof module === "undefined" || !module.exports || typeof module.exports.getStreams !== "function") return;
  var inner = module.exports.getStreams;
  module.exports.getStreams = function () { __msStart = Date.now(); return inner.apply(this, arguments); };
})();
// --- end speed budget ---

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
