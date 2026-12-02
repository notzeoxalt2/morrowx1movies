// XPass 1.0.0 (2026-12) — play.xpass.top TMDB embed player (JW Player front end).
// The embed page carries a signed dataUrl; its response is AES-GCM sealed with
// key = SHA-256("spv3-data-response|<build>|<path>|<token>"). The plain result lists
// servers, each with a playlist.json holding the real HLS/MP4 file. Subtitles come
// from sub.1x2.space. The "VRK" server is vidrock (already its own Morrow provider).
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

const XP_SITE = 'https://play.xpass.top';
const XP_SUBS = 'https://sub.1x2.space';
// Speed (2026-12): link checks end 3.3 s after the request started; a check still running
// then keeps its link (unverified). Requests are capped at 3-4 s.
const XP_CHECK_BUDGET_MS = 3300;
const XP_BUILD = 'spv3-build-1787821613-50e5fc97c9dce367';
const XP_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const XP_SKIP = /^VRK\b/i;
// The site plays these with no Referer at all.
const XP_NO_REFERER_HOSTS = /(^|\.)hakunaymatata\.com$/i;
// These hosts serve segments as redirects to image CDNs (PNG-wrapped TS) that the site's
// service worker unwraps; a native player can't, and the signed redirects often 403.
const XP_SW_HOSTS = /^(gle|tik|tok)\d*\.1x2\.space$/i;

async function xpFetch(url, options, timeoutMs) {
    let timer;
    try {
        return await Promise.race([
            // play.xpass.top rate-limits bursts and its signed data URLs are single-use: no hedged second request there.
            fetch(url, Object.assign({ timeoutMs: timeoutMs || 10000, noHedge: /^https:\/\/play\.xpass\.top\//.test(url) }, options || {})),
            new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('XPass request timed out')), timeoutMs || 10000); })
        ]);
    } finally { if (timer !== undefined) clearTimeout(timer); }
}

function xpB64Bytes(text) {
    let s = String(text).trim().replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    const bin = atob(s);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
}

async function xpOpen(dataUrl, sealed) {
    const parsed = new URL(dataUrl, XP_SITE);
    const token = parsed.searchParams.get('token') || '';
    const parts = token.split('.');
    if (parts.length !== 2 || !/^[0-9a-f]{64}$/.test(parts[1])) return null;
    const material = 'spv3-data-response|' + XP_BUILD + '|' + parsed.pathname + '|' + token;
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(material));
    const key = await crypto.subtle.importKey('raw', digest, { name: 'AES-GCM' }, false, ['decrypt']);
    const data = xpB64Bytes(sealed);
    if (data.length < 28) return null;
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: data.slice(0, 12) }, key, data.slice(12));
    return JSON.parse(new TextDecoder().decode(plain));
}

// The site answers bursts with HTTP 429: wait (max 4 s) and retry once.
async function xpGet(url, headers, timeoutMs) {
    for (let attempt = 0; attempt < 2; attempt++) {
        const response = await xpFetch(url, { headers }, timeoutMs);
        if (response.status !== 429 || attempt === 1) return response;
        const wait = Math.min(Math.max(Number(response.headers.get('retry-after')) || 1, 0.5), 1);
        await new Promise(resolve => setTimeout(resolve, wait * 1000));
    }
    return null;
}

async function xpPool(items, limit, worker) {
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

function xpHost(url) {
    try { return new URL(url).hostname; } catch (_) { return ''; }
}

function xpMediaHeaders(url) {
    if (XP_NO_REFERER_HOSTS.test(xpHost(url))) return { 'User-Agent': XP_UA };
    return { 'User-Agent': XP_UA, Referer: XP_SITE + '/', Origin: XP_SITE };
}

// HLS liveness: master -> first variant -> first segment. A segment that answers with an
// HTML/JSON error page or an image (disguised media a native player can't read) counts as dead.
async function xpHlsAlive(url, headers) {
    let response = await xpFetch(url, { headers }, 7000);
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
        response = await xpFetch(variantUrl, { headers }, 7000);
        if (!response.ok) return false;
        base = response.url || variantUrl;
        text = (await response.text()).replace(/^﻿/, '').trimStart();
        if (!text.startsWith('#EXTM3U')) return false;
        next = firstUri(text);
    }
    if (!next) return false;
    let segment;
    try {
        segment = await xpFetch(new URL(next.uri, base).href, { headers: Object.assign({ Range: 'bytes=0-1023' }, headers) }, 6000);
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
async function xpAlive(file, kind, headers) {
    try {
        if (kind === 'mp4') {
            const response = await xpFetch(file, { headers: Object.assign({ Range: 'bytes=0-1' }, headers) }, 8000);
            const type = String(response.headers.get('content-type') || '').toLowerCase();
            return (response.status === 206 || response.status === 200) && !/text\/html|json/.test(type);
        }
        return await xpHlsAlive(file, headers);
    } catch (_) { return false; }
}

async function xpSubtitles(suburl) {
    if (!suburl) return [];
    try {
        const response = await xpFetch(suburl, { headers: { 'User-Agent': XP_UA, Referer: XP_SITE + '/' } }, 3000);
        if (!response.ok) return [];
        const list = await response.json();
        return (Array.isArray(list) ? list : []).filter(t => t && typeof t.url === 'string' && t.url)
            .map(t => ({ url: /^https?:\/\//.test(t.url) ? t.url : XP_SUBS + t.url, language: t.language || 'und', name: t.display || t.label || t.language || 'Subtitle' }));
    } catch (_) { return []; }
}

function xpQuality(label) {
    const m = String(label || '').match(/(2160|1440|1080|720|480|360)p/i);
    return m ? m[1] + 'p' : 'Auto';
}

async function getStreams(tmdbId, mediaType, season, episode) {
    const type = mediaType === 'movie' ? 'movie' : (mediaType === 'tv' || mediaType === 'series') ? 'tv' : null;
    const id = String(tmdbId || '').replace(/^tmdb:/, '');
    if (!type || !/^\d+$/.test(id)) return [];
    season = Number(season); episode = Number(episode);
    if (type === 'tv' && (!Number.isInteger(season) || season < 1 || !Number.isInteger(episode) || episode < 1)) return [];

    const embedUrl = XP_SITE + '/e/' + (type === 'movie' ? 'movie/' + id : 'tv/' + id + '/' + season + '/' + episode);
    const pageHeaders = { 'User-Agent': XP_UA, Referer: embedUrl };
    try {
        const pageResponse = await xpGet(embedUrl, { 'User-Agent': XP_UA }, 4000);
        if (!pageResponse || !pageResponse.ok) return [];
        const html = await pageResponse.text();
        const dataUrl = (html.match(/var\s+dataUrl\s*=\s*"([^"]+)"/) || [])[1];
        if (!dataUrl) return [];
        const suburl = (html.match(/var\s+suburl\s*=\s*"([^"]+)"/) || [])[1] || '';
        const pageTitle = ((html.match(/<title>([^<]*)<\/title>/) || [])[1] || '').trim();

        const [sealedResponse, subtitles] = await Promise.all([
            xpGet(XP_SITE + dataUrl, pageHeaders, 4000),
            xpSubtitles(suburl)
        ]);
        if (!sealedResponse || !sealedResponse.ok) return [];
        const servers = await xpOpen(dataUrl, await sealedResponse.text());
        if (!Array.isArray(servers)) return [];

        const wanted = servers.filter(s => s && typeof s.url === 'string' && !XP_SKIP.test(String(s.name || '')));
        // Each source's liveness check starts as soon as its playlist arrives and must finish
        // within the overall budget; xpass itself only sees the (pooled) playlist requests.
        const pending = [];
        const check = (s) => __msBy(xpAlive(s.file, s.kind, xpMediaHeaders(s.file)), XP_CHECK_BUDGET_MS, 'unknown')
            .then(ok => { if (ok === 'unknown') s.unverified = true; return ok ? s : null; });
        await xpPool(wanted, 6, async server => {
            try {
                if (__msLeft(XP_CHECK_BUDGET_MS) < 500) return [];
                const response = await xpGet(new URL(server.url, XP_SITE).href, pageHeaders, Math.min(3000, Math.max(800, __msLeft(XP_CHECK_BUDGET_MS))));
                if (!response || !response.ok) return [];
                const text = await response.text();
                if (!/^\s*[\[{]/.test(text)) return [];
                const body = JSON.parse(text);
                const playlist = Array.isArray(body) ? body : body.playlist;
                const items = Array.isArray(playlist) ? playlist : [];
                for (const item of items) {
                    const sources = Array.isArray(item && item.sources) ? item.sources : [item];
                    const tracks = (Array.isArray(item && item.tracks) ? item.tracks : [])
                        .filter(t => t && /^https?:\/\//.test(String(t.file || '')) && (!t.kind || t.kind === 'captions' || t.kind === 'subtitles'))
                        .map(t => ({ url: t.file, language: t.language || t.label || 'und', name: t.label || t.language || 'Subtitle' }));
                    for (const source of sources) {
                        const file = source && typeof source.file === 'string' ? source.file : '';
                        if (!/^https?:\/\//i.test(file) || XP_SW_HOSTS.test(xpHost(file))) continue;
                        // cf-master playlists need per-segment key rewriting done by the site's JS; a native player can't do that.
                        if (/cf-master[^?]*\.txt\?/.test(file) && /[?&]kx=/.test(file)) continue;
                        const kind = source.type === 'mp4' || /\.mp4(\?|$)/i.test(file) ? 'mp4' : 'hls';
                        pending.push(check({ server: String(server.name || source.label || 'Server'), file, kind, label: source.label || server.name, tracks }));
                    }
                }
            } catch (_) { /* skip this server */ }
        });
        const checked = await Promise.all(pending);
        // Checked links first, unverified ones after them.
        return checked.filter(Boolean).sort((a, b) => (a.unverified ? 1 : 0) - (b.unverified ? 1 : 0)).map(s => ({
            name: 'XPass · ' + s.server,
            title: [pageTitle || null, xpQuality(s.label), s.kind === 'mp4' ? 'MP4' : 'HLS'].filter(Boolean).join(' · '),
            url: s.file,
            quality: xpQuality(s.label),
            type: s.kind === 'mp4' ? 'mp4' : 'm3u8',
            headers: xpMediaHeaders(s.file),
            subtitles: s.tracks.length ? s.tracks.concat(subtitles) : subtitles,
            provider: 'XPass'
        }));
    } catch (_) { return []; }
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
