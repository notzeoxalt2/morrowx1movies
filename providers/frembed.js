// Frembed 1.0.0 (2026-12) — French embed API, now at https://frembed.rest (docs: /api-docs;
// frembed.bar/.uno/.bond redirect here). Flow: /api/films?id={tmdb}&idType=tmdb or
// /api/series?id={tmdb}&sa={s}&epi={e}&idType=tmdb (needs a same-site Referer) -> every
// server link (/api/stream?...&server=...) 302-redirects to a file host (VOE, DoodStream,
// Uqload, ...) -> direct HLS/MP4 via the host extractors below. VF = French dub (language fr),
// VO = original audio, VOSTFR = original audio + French subs (language = TMDB original_language).
// Original-audio (English) streams are returned before the French dub.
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
            var list = await extractHost(l.host, FREMBED_BASE + '/', l.label);
            var checked = await Promise.all(list.map(async function (s) { return (await hostAlive(s)) ? s : null; }));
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

// --- Morrow: play check (shared snippet, keep identical across providers) ---
// Runs last on every stream list:
// 1. Play check (when MORROW_NET_CHECK is true for this provider): open each stream the way the
//    player does, with its own headers: HLS = playlist -> first variant -> first segment; files =
//    128 KB read 1 MB into the file. Dropped: HTTP errors, unreachable hosts, HTML/JSON error
//    pages, image-wrapped segments, ZIP archives, Drive mirrors over quota. Hosts reading under
//    0.2 MB/s stay, listed last. Checks run in parallel and never hold the answer more than
//    1.5 s: a link still being checked then is kept as "unknown", after the checked ones (a
//    Worker file mirror only if nothing checked out).
// 2. Status for the app: behaviorHints.morrowCheck = "ok" (media bytes read), "responds" (the URL
//    answered, media not confirmed) or "unknown" (not checked); behaviorHints.seekable = false
//    when the host ignores byte ranges.
// 3. Seek order: per file, range-capable links first, no-seek links (seekable=false) last, and a
//    no-seek link dropped when a seekable link to the same file answered.
// 4. Clean names (no emoji / "Working" / "Unverified" text, no zero-width sort tags) and a
//    clear Hindi label: "(Hindi) " in front and language "hi" for every stream with Hindi audio
//    (name/title/language, or a Hindi AUDIO rendition in the HLS master when it was read), and
//    for DUAL/MULTI-audio files of a Hindi-original title (TMDB original_language "hi").
var MORROW_NET_CHECK = true; // per provider: network play check on (true) or status/labels only (false)
(function () {
  if (typeof module === "undefined" || !module.exports || typeof module.exports.getStreams !== "function") return;
  var NET = typeof MORROW_NET_CHECK !== "undefined" && MORROW_NET_CHECK === true;
  var HINDI_RE = /\bhindi\b|\bhin\b|\[\s*hi\s*\]|\(\s*hi\s*\)|हिन्दी|हिंदी/i;
  // Hosts that ignore byte ranges (a Range GET answers 200): the player can't seek or resume.
  var NO_RANGE_RE = /^https:\/\/(video-downloads\.googleusercontent\.com|busycdn\.instadl\.rest)\/|^https:\/\/sun1\.warmsquare\.top\/(?![^?#]*m3u8)/i;
  var CHECK_MS = 1500, SLOW_BPS = 200000, SAMPLE = 131072;
  var inner = module.exports.getStreams;
  function hdrs(stream, extra) {
    var h = {}, src = (stream && stream.headers) || {};
    Object.keys(src).forEach(function (k) { if (src[k] != null && String(src[k]) !== "") h[k] = String(src[k]); });
    if (!Object.keys(h).some(function (k) { return k.toLowerCase() === "user-agent"; })) h["User-Agent"] = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
    return Object.assign(h, extra || {});
  }
  function get(url, headers, ms) { return fetch(url, { headers: headers, timeoutMs: Math.max(800, ms) }); }
  function bytes(res, max) {
    var len = Number(res.headers && res.headers.get && res.headers.get("content-length")) || 0;
    if (res.status === 200 && len > 4 * max) return Promise.resolve(null); // range ignored: don't pull the whole file
    if (typeof res.arrayBuffer === "function") return res.arrayBuffer().then(function (b) { return new Uint8Array(b); });
    return res.text().then(function (t) { var a = new Uint8Array(Math.min(t.length, max)); for (var i = 0; i < a.length; i++) a[i] = t.charCodeAt(i) & 255; return a; });
  }
  // HTTP errors are final; status 0 = no answer: a timeout is "unknown", a refused/unresolvable host is dead.
  function failed(res) {
    if (!res || !res.status) return /timed? ?out/i.test(String(res && res.statusText || "timeout")) ? { state: "unknown" } : { state: "dead" };
    return res.status >= 400 ? { state: "dead" } : null;
  }
  function head(a, n) { var s = ""; for (var i = 0; i < Math.min(n, a.length); i++) s += String.fromCharCode(a[i]); return s; }
  // "bad" = not media a player can read; "" = looks fine (or encrypted, which can't be judged).
  function badBytes(a, ct) {
    if (!a || !a.length) return "empty";
    var s = head(a, 64), t = s.replace(/^[\s﻿]+/, "").toLowerCase();
    if (/^<(!doctype|html|head|body|\?xml(?![\s\S]*mpd))/.test(t) || /^\{\s*"/.test(t) || /^error code/.test(t)) return "html/json";
    if (/^\x89png|^gif8|^\xff\xd8\xff|^bm/.test(s.toLowerCase()) || /^riff....webp/.test(s.toLowerCase())) return "image";
    if (/^pk\x03\x04/.test(s.toLowerCase()) || /zip|x-rar/.test(ct)) return "archive";
    return "";
  }
  function firstUri(text, base) {
    var lines = text.split(/\r?\n/).map(function (l) { return l.trim(); }), variant = false;
    for (var i = 0; i < lines.length; i++) {
      if (/^#EXT-X-STREAM-INF/.test(lines[i])) variant = true;
      else if (lines[i] && lines[i].charAt(0) !== "#") return { uri: new URL(lines[i], base).toString(), variant: variant };
    }
    return null;
  }
  // -> {state: "ok"|"dead"|"unknown", bps}
  async function check(stream, ms) {
    var t0 = Date.now(), left = function () { return ms - (Date.now() - t0); };
    var url = String(stream.url || "");
    var isHls = /m3u8|hls/i.test(String(stream.type || "")) || /\.m3u8|\/hls|\/playlist|master\.txt|\.txt(\?|$)|m3u8/i.test(url);
    var isDash = /mpd|dash/i.test(String(stream.type || "")) || /\.mpd(\?|$)/i.test(url);
    if (isDash) return { state: "unknown" };
    // Google's generated files ignore byte ranges (a check would pull the whole file); their providers check them.
    if (NO_RANGE_RE.test(url)) return { state: "skip" };
    if (!isHls) {
      // Files: a ranged read 1 MB in (Drive-backed mirrors over quota refuse it; tiny ranges pass).
      var res = await get(url, hdrs(stream, { Range: "bytes=1048576-" + (1048576 + SAMPLE - 1) }), left());
      if (res.status === 416) res = await get(url, hdrs(stream, { Range: "bytes=0-" + (SAMPLE - 1) }), left());
      if (failed(res)) return failed(res);
      var ct = String(res.headers.get("content-type") || "").toLowerCase();
      if (/text\/html|json/.test(ct)) return { state: "dead" };
      var t1 = Date.now(), body = await bytes(res, SAMPLE);
      if (!body) return { state: "responds", seekable: false };
      if (/^#EXTM3U/.test(head(body, 16).replace(/^[\s﻿]+/, ""))) isHls = true;
      else {
        if (res.status === 206 ? /html\/json|archive/.test(badBytes(body, ct)) : badBytes(body, ct)) return { state: "dead" };
        return { state: "ok", seekable: res.status === 206, bps: body.length / Math.max(0.05, (Date.now() - t0 - Math.min(t1 - t0, 300)) / 1000) };
      }
    }
    var cur = url, text = "", base = url, hindi = false;
    for (var hop = 0; hop < 3; hop++) {
      var r = await get(cur, hdrs(stream), left());
      if (failed(r)) return failed(r);
      base = r.url || cur;
      if ((Number(r.headers.get("content-length")) || 0) > 4 * SAMPLE) return { state: "responds" }; // a file, not a playlist
      text = String(await r.text()).replace(/^[\s﻿]+/, "");
      if (!/^#EXTM3U/.test(text)) return { state: "dead" };
      if (/#EXT-X-MEDIA:[^\n]*TYPE=AUDIO[^\n]*(LANGUAGE="(hi|hin|hindi)[^"]*"|NAME="[^"]*hindi)/i.test(text)) hindi = true;
      var next = firstUri(text, base);
      if (!next) return { state: "dead" };
      if (!next.variant) break;
      cur = next.uri;
    }
    var seg = firstUri(text, base);
    if (!seg || seg.variant) return { state: "responds", hindi: hindi };
    var mapUri = (text.match(/#EXT-X-MAP:[^\n]*URI="([^"]+)"/) || [])[1];
    var encrypted = /#EXT-X-KEY:METHOD=(AES|SAMPLE)/.test(text);
    var s0 = Date.now();
    var sr = await get(seg.uri, hdrs(stream, { Range: "bytes=0-" + (SAMPLE - 1) }), left());
    if (failed(sr)) return failed(sr);
    var sct = String(sr.headers.get("content-type") || "").toLowerCase();
    var s1 = Date.now(), sb = await bytes(sr, SAMPLE);
    if (!sb) return { state: "responds", hindi: hindi };
    var bad = badBytes(sb, sct);
    if (bad && !(encrypted && bad !== "empty" && !/html\/json/.test(bad))) return { state: "dead" };
    if (encrypted && bad) return { state: "responds", hindi: hindi };
    if (mapUri) { try { var mr = await get(new URL(mapUri, base).toString(), hdrs(stream), left()); if (failed(mr)) return failed(mr); } catch (e) {} }
    return { state: "ok", hindi: hindi, bps: sb.length / Math.max(0.05, (Date.now() - s0 - Math.min(s1 - s0, 300)) / 1000) };
  }

  // Check marks the providers used to put in names/titles ("✅ Working", "⚠️ Unverified", ...).
  // Emoji/pictographs (incl. flags) are removed from names and titles; plain text stays.
  var EMOJI_RE = /(?:[\u2190-\u21ff\u2300-\u23ff\u2460-\u24ff\u25a0-\u27bf\u2900-\u297f\u2b00-\u2bff\u3297\u3299]|\ud83c[\udc00-\udfff]|\ud83d[\udc00-\udfff]|\ud83e[\udc00-\udfff])[\ufe0e\ufe0f]?/g;
  function clean(text) {
    return String(text || "").replace(/[\u200b\u200c\u200d\ufeff]/g, "")
      .replace(/(\s*\|)?\s*(\u2705|\u2611\ufe0f?|\u2714\ufe0f?|\u26a0\ufe0f?)\s*(working|checked|verified|unverified|unchecked)?/gi, function (m, pipe) { return pipe ? "" : " "; })
      .replace(EMOJI_RE, " ").replace(/[\ufe0e\ufe0f]/g, "")
      .replace(/^[ \t]+/gm, "").replace(/[ \t]{2,}/g, " ").replace(/(\|[ \t]*){2,}/g, "| ").replace(/^[ \t]*[|\u2022\u00b7][ \t]*/gm, "")
      .replace(/[ \t]+$/gm, "").replace(/[ \t]*[|\u2022\u00b7]$/gm, "").replace(/[ \t]+$/gm, "").trim();
  }
  // Status when no network check ran here: a provider check mark means the URL answered.
  function hintState(s) {
    var t = String(s.name || "") + " " + String(s.title || "");
    if (/\u2705|\bworking\b|\bchecked\b/i.test(t) && !/unverified|unchecked/i.test(t)) return "responds";
    return "unknown";
  }
  function finish(s, v) {
    var bh = s.behaviorHints = Object.assign({}, s.behaviorHints || {});
    if (!bh.morrowCheck) {
      if (!v) bh.morrowCheck = hintState(s);
      else if (v.state === "ok") bh.morrowCheck = "ok";
      else if (v.state === "responds") bh.morrowCheck = "responds";
      else if (v.state === "skip") bh.morrowCheck = hintState(s) === "responds" ? "responds" : "unknown";
      else bh.morrowCheck = "unknown";
    }
    if (NO_RANGE_RE.test(String(s.url || "")) || (v && v.seekable === false)) bh.seekable = false;
    if (v && v.bps) bh.morrowSpeedMBps = Math.round(v.bps / 1e4) / 100;
    var rawText = String(s.name || "") + " " + String(s.title || "") + " " + String(s.description || "");
    s.name = clean(s.name);
    if (typeof s.title === "string") s.title = clean(s.title);
    if (typeof s.description === "string") s.description = clean(s.description);
    var lang = String(s.language || "").toLowerCase();
    var hindi = (v && v.hindi) || lang === "hi" || lang === "hin" || lang.indexOf("hindi") !== -1 ||
      HINDI_RE.test(rawText) || /\ud83c\uddee\ud83c\uddf3/.test(rawText);
    if (hindi) {
      if (!/^\(Hindi\)/.test(s.name)) s.name = ("(Hindi) " + s.name.replace(/\s*\(Hindi\)\s*/, " ")).trim();
      s.language = "hi";
    }
    return s;
  }
  // Hindi-original titles: their DUAL/MULTI-audio files carry Hindi even when the name doesn't say it.
  // One small TMDB request per provider call, started in parallel with the provider and cached.
  var ORIG_LANG = {};
  function originalLanguage(args) {
    var id = String(args[0] || "").replace(/^tmdb:/, ""), kind = args[1] === "movie" ? "movie" : "tv";
    if (!/^\d+$/.test(id) || !(args[1] === "movie" || args[1] === "tv" || args[1] === "series")) return Promise.resolve("");
    var key = kind + ":" + id;
    if (!ORIG_LANG[key]) {
      var apiKey = (typeof globalThis !== "undefined" && typeof globalThis.TMDB_API_KEY === "string" && globalThis.TMDB_API_KEY) || "439c478a771f35c05022f9feabcca01c";
      var timer;
      ORIG_LANG[key] = Promise.race([
        Promise.resolve(fetch("https://api.themoviedb.org/3/" + kind + "/" + id + "?api_key=" + apiKey, { timeoutMs: 2500 }))
          .then(function (r) { return r && r.ok ? r.json() : null; }).then(function (j) { return (j && j.original_language) || ""; }).catch(function () { return ""; }),
        new Promise(function (resolve) { timer = setTimeout(function () { resolve(""); }, 2500); })
      ]).then(function (v) { clearTimeout(timer); if (!v) delete ORIG_LANG[key]; return v; });
    }
    return ORIG_LANG[key];
  }
  async function tagHindiOriginal(list, args) {
    var dual = list.filter(function (s) {
      return s && typeof s === "object" && s.language !== "hi" &&
        /\bdual\b|\bmulti\b|dual[-_. ]?audio|multi[-_. ]?audio/i.test(String(s.name || "") + " " + String(s.title || "") + " " + String(s.url || ""));
    });
    if (!dual.length) return list;
    if ((await originalLanguage(args)) !== "hi") return list;
    dual.forEach(function (s) { s.language = "hi"; if (!/^\(Hindi\)/.test(String(s.name || ""))) s.name = ("(Hindi) " + String(s.name || "")).trim(); });
    return list;
  }

  // Seeking: per file, links that honour byte ranges come first (direct/R2/FSL/Pixeldrain, then
  // Worker mirrors), links that ignore ranges (Google "10Gbps" etc., seekable=false) last. A
  // no-seek link is dropped when a seekable link to the same file (same size or file name) answered.
  function fileKey(s) {
    var text = String(s.size || "") + " " + String(s.title || "") + " " + String(s.name || "");
    var m = text.match(/(\d+(?:\.\d+)?)\s*(GB|MB)\b/i);
    if (m) return "size:" + Number(m[1]).toFixed(1) + m[2].toUpperCase();
    var f = String(s.url || "").split(/[?#]/)[0].split("/").pop();
    try { f = decodeURIComponent(f); } catch (e) {}
    return /\.(mkv|mp4|avi|webm)$/i.test(f) ? "file:" + f.toLowerCase() : "";
  }
  function seekTier(s) {
    var bh = s.behaviorHints || {}, url = String(s.url || "");
    if (bh.seekable === false || NO_RANGE_RE.test(url)) return 3;
    if (bh.morrowSlow || /^https?:\/\/[^\/?#]+\.workers\.dev\//i.test(url)) return 2;
    return 1;
  }
  function seekOrder(list) {
    var seekableFiles = {};
    list.forEach(function (s) {
      if (!s || typeof s !== "object") return;
      var bh = s.behaviorHints || {}, k = fileKey(s);
      if (k && seekTier(s) < 3 && (bh.morrowCheck === "ok" || bh.morrowCheck === "responds")) seekableFiles[k] = true;
    });
    var kept = list.filter(function (s) {
      if (!s || typeof s !== "object") return true;
      var k = fileKey(s);
      return !(seekTier(s) === 3 && k && seekableFiles[k]);
    });
    return kept.map(function (s, i) { return { s: s, t: s && typeof s === "object" ? seekTier(s) : 1, i: i }; })
      .sort(function (a, b) { return (a.t - b.t) || (a.i - b.i); }).map(function (o) { return o.s; });
  }
  module.exports.getStreams = async function () {
    var args = Array.prototype.slice.call(arguments);
    // Started alongside the provider (not after it), so a fast answer never waits on TMDB.
    originalLanguage(args).catch(function () { return ""; });
    var list = await inner.apply(this, arguments);
    if (!Array.isArray(list) || !list.length) return Array.isArray(list) ? list : [];
    if (!NET) return seekOrder(await tagHindiOriginal(list.map(function (s) { return s && typeof s === "object" ? finish(s, null) : s; }), args));
    var ms = CHECK_MS;
    var verdicts = await Promise.all(list.map(function (s) {
      if (!s || !s.url || s.noPlayCheck) return Promise.resolve({ state: "skip" });
      var timer;
      return Promise.race([
        check(s, ms).catch(function () { return { state: "unknown" }; }),
        new Promise(function (resolve) { timer = setTimeout(function () { resolve({ state: "unknown" }); }, ms); })
      ]).then(function (v) { clearTimeout(timer); return v; });
    }));
    var out = [], anyOk = verdicts.some(function (v) { return v.state === "ok"; });
    list.forEach(function (s, i) {
      var v = verdicts[i];
      if (!s || v.state === "dead") return;
      // Unchecked Drive-index Worker mirrors ("/<hash>::<hash>/") are mostly over quota: keep them only if nothing checked out.
      if (v.state === "unknown" && anyOk && /^https?:\/\/[^\/?#]+\.workers\.dev\/[0-9a-f]{20,}::/i.test(String(s.url))) return;
      if (s.noPlayCheck) delete s.noPlayCheck;
      var slow = v.state === "ok" && v.bps > 0 && v.bps < SLOW_BPS;
      finish(s, v);
      if (slow) {
        s.behaviorHints.morrowSlow = true;
        s.title = String(s.title || "") + (s.title ? "\n" : "") + "Slow host (" + (v.bps / 1e6).toFixed(2) + " MB/s)";
      }
      out.push({ s: s, rank: v.state === "ok" ? (slow ? 2 : 0) : v.state === "unknown" ? 1 : 0.5, i: i });
    });
    out.sort(function (a, b) { return (a.rank - b.rank) || (a.i - b.i); });
    return seekOrder(await tagHindiOriginal(out.map(function (o) { return o.s; }), args));
  };
})();
// --- end play check ---
