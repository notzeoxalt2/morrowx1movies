// VidNest 1.0.0 (2026-12) — vidnest.fun TMDB embed player.
// Every server is a JSON endpoint on promox.vidnest.fun. Responses are sealed as
// {v:2, n, d}: AES-GCM, key = SHA-256("<n>|<site key>"), iv = first 12 bytes of d.
// "Gama" is the vidzee.wtf backend (vidzee itself needs a WASM decrypt; this route does not).
// The "Hexa" server is vidlink, which Morrow already has as its own provider, so it is left out.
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

const VN_API = 'https://promox.vidnest.fun';
const VN_SITE = 'https://vidnest.fun';
const VN_KEY = 'K3p8vQ2mX9rL5wZ0fN7bG1sH4tJ6dC9_y8S3wM1nQ5pL2';
const VN_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
// Server label -> promox path segment (the upstream it wraps).
const VN_SERVERS = [
    { name: 'Catflix', path: 'yflix' },
    { name: 'Filxer', path: 'rogflix' },
    { name: 'Gama', path: 'vidzee' },
    { name: 'Lamda', path: 'ophim' },
    { name: 'Beta', path: 'flixhq' },
    { name: 'Alfa', path: 'onehd' },
    { name: 'Prime', path: 'rpmvid' },
    { name: 'Zeta', path: 'nextgencloudfabric' },
    { name: 'Ophim', path: 'klikxxi' },
    { name: 'Delta', path: 'allmovies' },
    // goodstream.cc (Sigma) sits behind a Cloudflare rule that turns away curl/ffmpeg-style
    // clients; Morrow's fetch passes it, but keep it last in case the player is refused.
    { name: 'Sigma', path: 'hollymoviehd' }
];

async function vnFetch(url, options, timeoutMs) {
    let timer;
    try {
        return await Promise.race([
            fetch(url, Object.assign({ timeoutMs: timeoutMs || 10000 }, options || {})),
            new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('VidNest request timed out')), timeoutMs || 10000); })
        ]);
    } finally { if (timer !== undefined) clearTimeout(timer); }
}

function vnB64Bytes(text) {
    let s = String(text).replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    const bin = atob(s);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
}

function vnNonce() {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
    let s = '';
    for (let i = 0; i < 22; i++) s += chars[Math.floor(Math.random() * chars.length)];
    return s;
}

async function vnOpen(body) {
    if (!body || body.v !== 2 || !body.d) return body;
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(body.n + '|' + VN_KEY));
    const key = await crypto.subtle.importKey('raw', digest, { name: 'AES-GCM' }, false, ['decrypt']);
    const data = vnB64Bytes(body.d);
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: data.slice(0, 12) }, key, data.slice(12));
    const text = new TextDecoder().decode(plain);
    try { return JSON.parse(text); } catch (_) { return null; }
}

function vnAbs(url) {
    if (typeof url !== 'string' || !url.trim()) return '';
    const u = url.trim().replace(/\s+/g, '');
    if (/^https?:\/\//i.test(u)) return u;
    if (u.startsWith('/')) return VN_API + u;
    return '';
}

function vnCleanHeaders(headers) {
    const out = {};
    if (!headers || typeof headers !== 'object') return out;
    for (const name of Object.keys(headers)) {
        const lower = name.trim().toLowerCase();
        if (!lower || lower === 'range' || lower === 'connection' || lower === 'accept' || lower === 'host') continue;
        out[name.trim()] = String(headers[name]).trim();
    }
    return out;
}

function vnQuality(value) {
    const m = String(value || '').match(/(2160|1440|1080|720|480|360|240)p?/i);
    if (m) return m[1] + 'p';
    if (/4k/i.test(String(value || ''))) return '2160p';
    return 'Auto';
}

function vnLanguage(value) {
    const v = String(value || '').trim();
    if (!v || /^(auto|original|multi|original audio)$/i.test(v) || /^\d{3,4}p$/i.test(v) || /^[A-Z]{2}-\d+$/.test(v)) return '';
    return v;
}

// Normalise the handful of response shapes the servers use into [{url, headers, quality, language, kind}].
function vnSources(body) {
    if (!body || typeof body !== 'object') return [];
    const top = vnCleanHeaders(body.headers);
    const list = [];
    const push = (s) => {
        const url = vnAbs(s && (s.url || s.file || s.playlist));
        if (!url) return;
        const kind = s.type === 'mp4' || /\.mp4(\?|$)/i.test(url) ? 'mp4' : 'hls';
        list.push({ url, headers: Object.assign({}, top, vnCleanHeaders(s.headers)), quality: vnQuality(s.quality), language: vnLanguage(s.language), kind });
    };
    for (const key of ['streams', 'sources']) if (Array.isArray(body[key])) body[key].forEach(push);
    if (!list.length && (body.url || body.playlist)) push(body);
    return list;
}

function vnSubtitles(body) {
    const tracks = body && Array.isArray(body.subtitles) ? body.subtitles : [];
    return tracks.map(t => ({ url: vnAbs(t && (t.url || t.file)), language: (t && (t.lang || t.label || t.language)) || 'und', name: (t && (t.label || t.lang || t.language)) || 'Subtitle' }))
        .filter(t => t.url);
}

// Fallback subtitles, same order as the site: wyzie first, then sub.vdrk.site.
async function vnExternalSubtitles(id, type, season, episode) {
    try {
        let url = 'https://sub.wyzie.io/search?id=' + id + (type === 'tv' ? '&season=' + season + '&episode=' + episode : '') + '&key=wyzie-bdc33980f1590134693cda293930eade';
        const response = await vnFetch(url, { headers: { 'User-Agent': VN_UA } }, 3000);
        if (response.ok) {
            const list = await response.json();
            const out = (Array.isArray(list) ? list : []).filter(t => t && /^https?:\/\//.test(String(t.url || '')))
                .map(t => ({ url: t.url, language: t.language || t.display || 'und', name: t.display || t.language || 'Subtitle' }));
            if (out.length) return out;
        }
    } catch (_) { /* fall through */ }
    try {
        const url = type === 'tv' ? 'https://sub.vdrk.site/v2/tv/' + id + '/' + season + '/' + episode : 'https://sub.vdrk.site/v2/movie/' + id;
        const response = await vnFetch(url, { headers: { 'User-Agent': VN_UA } }, 6000);
        if (!response.ok) return [];
        const list = await response.json();
        return (Array.isArray(list) ? list : []).filter(t => t && /^https?:\/\//.test(String(t.file || '')))
            .map(t => ({ url: t.file, language: t.label || 'und', name: t.label || 'Subtitle' }));
    } catch (_) { return []; }
}

// HLS liveness: master -> first variant -> first segment. A segment that answers with an
// HTML/JSON error page or an image (disguised media a native player can't read) counts as dead.
async function vnHlsAlive(url, headers) {
    let response = await vnFetch(url, { headers }, 7000);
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
        response = await vnFetch(variantUrl, { headers }, 7000);
        if (!response.ok) return false;
        base = response.url || variantUrl;
        text = (await response.text()).replace(/^﻿/, '').trimStart();
        if (!text.startsWith('#EXTM3U')) return false;
        next = firstUri(text);
    }
    if (!next) return false;
    let segment;
    try {
        segment = await vnFetch(new URL(next.uri, base).href, { headers: Object.assign({ Range: 'bytes=0-1023' }, headers) }, 6000);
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

// Drop dead links: HLS must answer with a playlist, MP4/MKV with media bytes.
async function vnAlive(source) {
    try {
        const headers = Object.assign({ 'User-Agent': VN_UA }, source.headers);
        if (source.kind === 'mp4' || /\.(mkv|mp4)(\?|$)/i.test(source.url)) {
            const response = await vnFetch(source.url, { headers: Object.assign({ Range: 'bytes=0-1' }, headers) }, 8000);
            const type = String(response.headers.get('content-type') || '').toLowerCase();
            return (response.status === 206 || response.status === 200) && !/text\/html|json/.test(type);
        }
        return await vnHlsAlive(source.url, headers);
    } catch (_) { return false; }
}

async function getStreams(tmdbId, mediaType, season, episode) {
    const type = mediaType === 'movie' ? 'movie' : (mediaType === 'tv' || mediaType === 'series') ? 'tv' : null;
    const id = String(tmdbId || '').replace(/^tmdb:/, '');
    if (!type || !/^\d+$/.test(id)) return [];
    season = Number(season); episode = Number(episode);
    if (type === 'tv' && (!Number.isInteger(season) || season < 1 || !Number.isInteger(episode) || episode < 1)) return [];

    const tail = type === 'movie' ? '/movie/' + id : '/tv/' + id + '/' + season + '/' + episode;
    const apiHeaders = { 'User-Agent': VN_UA, Referer: VN_SITE + '/', Origin: VN_SITE, Accept: 'application/json' };
    const label = type === 'tv' ? 'S' + season + 'E' + episode : '';
    // Speed (2026-12): fallback subtitles load in parallel from the start and are attached
    // only if they arrive in time; server calls are capped at 2.8 s and link checks still
    // running at 3 s keep the link (unverified).
    const externalP = vnExternalSubtitles(id, type, season, episode).catch(() => []);
    const external = () => __msBy(externalP, 3200, []);

    const perServer = await Promise.all(VN_SERVERS.map(async server => {
        try {
            const path = '/' + server.path + tail;
            const response = await vnFetch(VN_API + path + '?_n=' + vnNonce(), { headers: apiHeaders }, 2800);
            if (!response.ok) return [];
            const body = await vnOpen(await response.json());
            const sources = vnSources(body);
            if (!sources.length) return [];
            const alive = (await Promise.all(sources.map(async s => (await __msBy(vnAlive(s), Math.min(3000, Date.now() - __msStart + 700), true)) ? s : null))).filter(Boolean);
            if (!alive.length) return [];
            let subtitles = vnSubtitles(body);
            if (!subtitles.length) subtitles = await external();
            const title = body && body.title ? String(body.title) + (body.year ? ' (' + body.year + ')' : '') : '';
            return alive.map(s => ({
                name: 'VidNest · ' + server.name,
                title: [title || label || null, s.quality, s.language || null, s.kind === 'mp4' ? 'MP4' : 'HLS'].filter(Boolean).join(' · '),
                url: s.url,
                quality: s.quality,
                type: s.kind === 'mp4' ? (/\.mkv(\?|$)/i.test(s.url) ? 'mkv' : 'mp4') : 'm3u8',
                language: s.language || undefined,
                headers: Object.assign({ 'User-Agent': VN_UA }, s.headers),
                subtitles,
                provider: 'VidNest'
            }));
        } catch (_) { return []; }
    }));
    return perServer.reduce((all, list) => all.concat(list), []);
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
