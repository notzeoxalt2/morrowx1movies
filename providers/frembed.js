// Frembed 1.0.0 (2026-12) — French embed API, now at https://frembed.rest (docs: /api-docs;
// frembed.bar/.uno/.bond redirect here). Flow: /api/films?id={tmdb}&idType=tmdb or
// /api/series?id={tmdb}&sa={s}&epi={e}&idType=tmdb (needs a same-site Referer) -> every
// server link (/api/stream?...&server=...) 302-redirects to a file host (VOE, DoodStream,
// Uqload, ...) -> direct HLS/MP4 via the host extractors below. VF = French dub (language fr),
// VO = original audio, VOSTFR = original audio + French subs (language = TMDB original_language).
// Original-audio (English) streams are returned before the French dub.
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

var FREMBED_BASE = 'https://frembed.rest';

async function frembedResolve(path, referer) {
    var r = await hostFetch(FREMBED_BASE + path, { redirect: 'manual', headers: { Referer: referer } }, 8000);
    var loc = r.headers && r.headers.get && r.headers.get('location');
    if (loc) return absUrl(loc, FREMBED_BASE);
    // Runtimes that follow redirects anyway land on the host page itself.
    if (r.url && r.url.indexOf(FREMBED_BASE) !== 0) return r.url;
    return null;
}

function frembedLinks(data) {
    var out = [], seen = {};
    function add(path, lang, label) {
        if (!path || typeof path !== 'string' || seen[path]) return;
        seen[path] = 1;
        out.push({ path: path, lang: lang, label: label || '' });
    }
    (Array.isArray(data.links) ? data.links : []).forEach(function (l) {
        add(l.url, String(l.lang || 'vf').toLowerCase(), (l.host && (l.host.name || l.host.slug)) || l.label);
    });
    // Legacy numbered slots (link1..link7, link1vostfr.., link1vo..; series also "link").
    for (var i = 1; i <= 7; i++) {
        add(data['link' + i], 'vf');
        add(data['link' + i + 'vostfr'], 'vostfr');
        add(data['link' + i + 'vo'], 'vo');
    }
    add(data.link, 'vf');
    add(data.link_vostfr, 'vostfr');
    return out;
}

var FREMBED_LANG = { vf: { tag: 'VF (French dub)', language: 'fr' }, vostfr: { tag: 'VOSTFR (original audio, FR subs)', language: null }, vo: { tag: 'VO (original audio)', language: null } };

async function getStreams(tmdbId, mediaType, season, episode) {
    var type = mediaType === 'movie' ? 'movie' : (mediaType === 'tv' || mediaType === 'series') ? 'tv' : null;
    var id = String(tmdbId || '').replace(/^tmdb:/, '');
    if (!type || !/^\d+$/.test(id)) return [];
    season = Number(season); episode = Number(episode);
    if (type === 'tv' && !(season >= 1 && episode >= 1)) return [];
    try {
        var playerPage = type === 'movie'
            ? FREMBED_BASE + '/films?id=' + id
            : FREMBED_BASE + '/series?id=' + id + '&sa=' + season + '&epi=' + episode;
        var api = type === 'movie'
            ? '/api/films?id=' + id + '&idType=tmdb'
            : '/api/series?id=' + id + '&sa=' + season + '&epi=' + episode + '&idType=tmdb';
        var r = await hostFetch(FREMBED_BASE + api, { headers: { Referer: playerPage, Accept: 'application/json' } }, 10000);
        if (!r.ok) return [];
        var data = await r.json();
        if (!data || data.error || String(data.tmdb) !== id) return [];
        if (type === 'tv' && (Number(data.sa) !== season || Number(data.epi) !== episode)) return [];
        var title = String(data.title || data.title_fr || '') + (type === 'tv' ? ' S' + season + 'E' + episode : '');

        // Resolve every server slot to its host URL, then drop duplicates (slots often repeat).
        var rankLang = { vo: 0, vostfr: 1, vf: 2 };
        var links = frembedLinks(data).slice().sort(function (a, b) { return (rankLang[a.lang] == null ? 3 : rankLang[a.lang]) - (rankLang[b.lang] == null ? 3 : rankLang[b.lang]); });
        if (!links.length) return [];
        var origLang = 'und';
        if (links.some(function (l) { return l.lang !== 'vf'; })) {
            try {
                var key = (typeof globalThis.TMDB_API_KEY === 'string' && globalThis.TMDB_API_KEY.trim()) || '439c478a771f35c05022f9feabcca01c';
                var tr = await hostFetch('https://api.themoviedb.org/3/' + type + '/' + id + '?api_key=' + encodeURIComponent(key), { headers: { Accept: 'application/json' } }, 8000);
                if (tr.ok) origLang = (await tr.json()).original_language || 'und';
            } catch (_) {}
        }
        var resolved = await Promise.all(links.map(async function (l) {
            try { return Object.assign({ host: await frembedResolve(l.path, playerPage) }, l); } catch (_) { return null; }
        }));
        var hosts = [], seenHost = {};
        resolved.forEach(function (l) {
            if (!l || !l.host || seenHost[l.host]) return;
            seenHost[l.host] = 1;
            hosts.push(l);
        });

        var results = await Promise.all(hosts.map(async function (l, index) {
            // Speed (2026-12): a host page still loading 3.5 s after the request started is skipped,
            // and a link check still running 0.7 s after it starts keeps the link (unverified).
            var list = await __msBy(extractHost(l.host, FREMBED_BASE + '/', l.label), 3500, []);
            var checkBy = Date.now() - __msStart + 700;
            var checked = await Promise.all(list.map(async function (s) { return (await __msBy(hostAlive(s), checkBy, true)) ? s : null; }));
            var lang = FREMBED_LANG[l.lang] || FREMBED_LANG.vf;
            var code = lang.language || origLang;
            var langTag = '[' + code.toUpperCase() + ']';
            return checked.filter(Boolean).map(function (s) {
                return {
                    name: 'Frembed · ' + lang.tag + ' ' + langTag + ' · ' + hostLabel(l.host, l.label) + (s.tag ? ' ' + s.tag : ''),
                    title: [title.trim(), s.fileName].filter(Boolean).join(' · ') + ' · ' + lang.tag + ' ' + langTag,
                    url: s.url,
                    type: s.type,
                    quality: 'Auto',
                    language: code,
                    provider: 'Frembed',
                    headers: s.headers,
                    subtitles: s.subtitles || []
                };
            });
        }));
        var rank = function (st) { return st.language === 'en' ? 0 : st.language === 'hi' ? 1 : 2; };
        return [].concat.apply([], results).sort(function (a, b) { return rank(a) - rank(b); });
    } catch (_) { return []; }
}

module.exports = { getStreams };
// ---------------------------------------------------------------------------
// File-host extractors (VOE, DoodStream, MixDrop, Dropload, SuperVideo, Uqload
// and any other jwplayer/P.A.C.K.E.R. page). Plain HTTP + string decoding only.
// ---------------------------------------------------------------------------
var HOST_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

function hostFetch(url, options, timeoutMs) {
    var ms = timeoutMs || 10000;
    var opts = Object.assign({ timeoutMs: ms }, options || {});
    opts.headers = Object.assign({ 'User-Agent': HOST_UA }, (options && options.headers) || {});
    var timer;
    return Promise.race([
        fetch(url, opts),
        new Promise(function (_, reject) { timer = setTimeout(function () { reject(new Error('timeout ' + url)); }, ms + 500); })
    ]).then(function (r) { clearTimeout(timer); return r; }, function (e) { clearTimeout(timer); throw e; });
}

function hostOrigin(url) {
    try { var u = new URL(url); return u.protocol + '//' + u.host; } catch (_) { return ''; }
}

// Dean Edwards P.A.C.K.E.R. unpacker (eval(function(p,a,c,k,e,d){...})).
function unpackAll(html) {
    var out = [];
    var re = /eval\(function\(p,a,c,k,e,[rd]\)\{[\s\S]*?\}\('([\s\S]*?)',(\d+),(\d+),'([\s\S]*?)'\.split\('\|'\)/g;
    var m;
    while ((m = re.exec(html))) {
        var p = m[1].replace(/\\'/g, "'"), a = parseInt(m[2], 10), c = parseInt(m[3], 10), k = m[4].split('|');
        var enc = function (n) { return (n < a ? '' : enc(Math.floor(n / a))) + ((n = n % a) > 35 ? String.fromCharCode(n + 29) : n.toString(36)); };
        var dict = {};
        while (c--) dict[enc(c)] = k[c] || enc(c);
        out.push(p.replace(/\b\w+\b/g, function (w) { return Object.prototype.hasOwnProperty.call(dict, w) ? dict[w] : w; }));
    }
    return out.join('\n');
}

function absUrl(u, base) {
    if (!u) return '';
    if (u.indexOf('//') === 0) return 'https:' + u;
    try { return new URL(u, base).href; } catch (_) { return u; }
}

// jwplayer-style pages (Dropload, SuperVideo, Uqload, generic).
function extractJwPlayer(html, pageUrl) {
    var code = unpackAll(html) + '\n' + html;
    var files = [];
    var srcBlock = code.match(/sources\s*:\s*\[([\s\S]*?)\]/);
    var scan = srcBlock ? srcBlock[1] : code;
    var fre = /file\s*:\s*["']([^"']+\.(?:m3u8|mp4|mkv)[^"']*)["']/g, fm;
    while ((fm = fre.exec(scan))) files.push(absUrl(fm[1], pageUrl));
    if (!files.length) {
        var any = code.match(/["'](https?:\/\/[^"']+\.m3u8[^"']*)["']/);
        if (any) files.push(any[1]);
    }
    var subs = [];
    var tre = /\{[^{}]*?file\s*:\s*["']([^"']+\.(?:vtt|srt)[^"']*)["'][^{}]*?\}/g, tm;
    while ((tm = tre.exec(code))) {
        var obj = tm[0];
        if (/kind\s*:\s*["']thumbnails/.test(obj) || /_search\.vtt|empty\.srt|\/srt\//.test(tm[1])) continue;
        var lab = (obj.match(/label\s*:\s*["']([^"']+)/) || [])[1] || 'Subtitle';
        subs.push({ url: absUrl(tm[1], pageUrl), name: lab, language: lab.slice(0, 2).toLowerCase() });
    }
    var title = (code.match(/title\s*:\s*["']([^"']{3,200})["']/) || [])[1] || (html.match(/<title>([^<]*)<\/title>/i) || [])[1] || '';
    var duration = parseFloat((code.match(/duration\s*:\s*["']?([\d.]+)/) || [])[1] || '0');
    return files.length ? { url: files[0], subtitles: subs, fileName: title.trim(), duration: duration } : null;
}

// VOE: JSON blob -> rot13 -> strip junk markers -> b64 -> shift(-3) -> reverse -> b64 -> JSON.
function voeDecode(s) {
    s = s.replace(/[a-zA-Z]/g, function (ch) {
        var base = ch <= 'Z' ? 65 : 97;
        return String.fromCharCode((ch.charCodeAt(0) - base + 13) % 26 + base);
    });
    ['@$', '^^', '~@', '%?', '*~', '!!', '#&'].forEach(function (p) { s = s.split(p).join(''); });
    s = atob(s);
    var shifted = '';
    for (var i = 0; i < s.length; i++) shifted += String.fromCharCode(s.charCodeAt(i) - 3);
    s = atob(shifted.split('').reverse().join(''));
    try { s = decodeURIComponent(escape(s)); } catch (_) {}
    return JSON.parse(s);
}

async function extractVoe(url, referer) {
    var res = await hostFetch(url, { headers: { Referer: referer } });
    var html = await res.text();
    var finalUrl = res.url || url;
    if (html.indexOf('application/json') < 0) {
        var redir = html.match(/window\.location\.href\s*=\s*['"]([^'"]+)['"]/);
        if (redir) {
            finalUrl = redir[1];
            res = await hostFetch(finalUrl, { headers: { Referer: referer } });
            html = await res.text();
            finalUrl = res.url || finalUrl;
        }
    }
    var m = html.match(/<script type="application\/json">\s*\[\s*"([^"]+)"\s*\]/);
    if (!m) return null;
    var data = voeDecode(m[1]);
    var origin = hostOrigin(finalUrl);
    var subs = (Array.isArray(data.captions) ? data.captions : []).map(function (c) {
        return { url: absUrl(c.file || c.src, finalUrl), name: c.label || 'Subtitle', language: c.language || c.lang || (c.label || '').slice(0, 2).toLowerCase() };
    }).filter(function (c) { return /^https?:/.test(c.url); });
    var out = [];
    var headers = { Referer: origin + '/', Origin: origin, 'User-Agent': HOST_UA };
    if (data.source) out.push({ url: data.source, type: 'm3u8', headers: headers, subtitles: subs, fileName: data.title || '' });
    if (data.direct_access_url) out.push({ url: data.direct_access_url, type: 'mp4', headers: headers, subtitles: subs, fileName: data.title || '', tag: 'MP4' });
    return out;
}

async function extractDood(url, referer) {
    var res = await hostFetch(url, { headers: { Referer: referer } });
    var html = await res.text();
    var finalUrl = res.url || url;
    var origin = hostOrigin(finalUrl);
    var pass = html.match(/\/pass_md5\/[^'"\s]+/);
    if (!pass) return null;
    var token = pass[0].split('/').pop();
    var r2 = await hostFetch(origin + pass[0], { headers: { Referer: finalUrl } });
    var base = (await r2.text()).trim();
    if (!/^https?:\/\//.test(base)) return null;
    var chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789', rnd = '';
    for (var i = 0; i < 10; i++) rnd += chars.charAt(Math.floor(Math.random() * chars.length));
    var title = ((html.match(/<title>([^<]*)<\/title>/i) || [])[1] || '').replace(/\s*-\s*DoodStream\s*$/i, '').trim();
    if (/^[a-z0-9]{12,}$/i.test(title)) title = ''; // upload id, not a name
    return [{ url: base + rnd + '?token=' + token + '&expiry=' + Date.now(), type: 'mp4', headers: { Referer: origin + '/', 'User-Agent': HOST_UA }, subtitles: [], fileName: title }];
}

async function extractMixdrop(url, referer) {
    var res = await hostFetch(url, { headers: { Referer: referer } });
    var html = await res.text();
    var finalUrl = res.url || url;
    var code = unpackAll(html);
    var w = code.match(/MDCore\.wurl\s*=\s*"([^"]+)"/);
    if (!w) return null;
    var origin = hostOrigin(finalUrl);
    var subs = [];
    var rs = code.match(/MDCore\.remotesub\s*=\s*"([^"]+)"/);
    if (rs && rs[1].trim()) subs.push({ url: absUrl(decodeURIComponent(rs[1]), finalUrl), name: 'Subtitle', language: 'und' });
    var title = ((html.match(/<title>([^<]*)<\/title>/i) || [])[1] || '').replace(/^\s*MixDrop\s*-\s*Watch\s*/i, '').trim();
    return [{ url: absUrl(w[1], finalUrl), type: 'mp4', headers: { Referer: origin + '/', 'User-Agent': HOST_UA }, subtitles: subs, fileName: title }];
}

async function extractJwHost(url, referer) {
    var res = await hostFetch(url, { headers: { Referer: referer } });
    var html = await res.text();
    var finalUrl = res.url || url;
    var r = extractJwPlayer(html, finalUrl);
    if (!r) return null;
    var origin = hostOrigin(finalUrl);
    r.type = /\.m3u8/.test(r.url) ? 'm3u8' : 'mp4';
    r.headers = { Referer: origin + '/', Origin: origin, 'User-Agent': HOST_UA };
    return [r];
}

function hostKind(url, hint) {
    var s = (String(hint || '') + ' ' + String(url || '')).toLowerCase();
    if (/voe|walterprettytheir|caseyseemavoid|goofy-banana/.test(s)) return 'voe';
    if (/dood|playmogo|d0o0d|ds2play|dooood|vide0|myvidplay/.test(s)) return 'dood';
    if (/mixdrop|mxdrop|mixdrp|m1xdrop/.test(s)) return 'mixdrop';
    if (/netu|hqq|waaw/.test(s)) return 'netu';
    return 'jw';
}

function hostLabel(url, hint) {
    var k = hostKind(url, hint);
    if (k === 'voe') return 'VOE';
    if (k === 'dood') return 'DoodStream';
    if (k === 'mixdrop') return 'MixDrop';
    var s = (String(hint || '') + ' ' + String(url || '')).toLowerCase();
    if (/dropload|dr0pstream|dropcdn/.test(s)) return 'Dropload';
    if (/supervideo|superplayer|supercdn/.test(s)) return 'SuperVideo';
    if (/uqload/.test(s)) return 'Uqload';
    try { return new URL(url).hostname.replace(/^www\./, ''); } catch (_) { return 'Server'; }
}

// Returns [{url,type,headers,subtitles,fileName,tag?}] or [] for one embed URL.
async function extractHost(url, referer, hint) {
    try {
        var kind = hostKind(url, hint);
        var r = null;
        if (kind === 'netu') return []; // hqq/netu needs reCAPTCHA: not supported
        if (kind === 'voe') r = await extractVoe(url, referer);
        else if (kind === 'dood') r = await extractDood(url, referer);
        else if (kind === 'mixdrop') r = await extractMixdrop(url, referer);
        else r = await extractJwHost(url, referer);
        return Array.isArray(r) ? r : [];
    } catch (_) { return []; }
}

// Cheap liveness check: HLS must start with #EXTM3U, files must answer 200/206.
async function hostAlive(stream) {
    try {
        if (stream.type === 'm3u8') {
            var r = await hostFetch(stream.url, { headers: stream.headers }, 7000);
            if (!r.ok) return false;
            return (await r.text()).replace(/^﻿/, '').trimStart().indexOf('#EXTM3U') === 0;
        }
        var h = Object.assign({}, stream.headers, { Range: 'bytes=0-1' });
        var r2 = await hostFetch(stream.url, { headers: h }, 7000);
        return r2.status === 200 || r2.status === 206;
    } catch (_) { return false; }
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
