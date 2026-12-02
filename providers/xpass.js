// XPass 1.0.0 (2026-12) — play.xpass.top TMDB embed player (JW Player front end).
// The embed page carries a signed dataUrl; its response is AES-GCM sealed with
// key = SHA-256("spv3-data-response|<build>|<path>|<token>"). The plain result lists
// servers, each with a playlist.json holding the real HLS/MP4 file. Subtitles come
// from sub.1x2.space. The "VRK" server is vidrock (already its own Morrow provider).
const XP_SITE = 'https://play.xpass.top';
const XP_SUBS = 'https://sub.1x2.space';
const XP_CHECK_BUDGET_MS = 9000;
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
            fetch(url, Object.assign({ timeoutMs: timeoutMs || 10000 }, options || {})),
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
        const wait = Math.min(Math.max(Number(response.headers.get('retry-after')) || 2, 1), 4);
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
        const response = await xpFetch(suburl, { headers: { 'User-Agent': XP_UA, Referer: XP_SITE + '/' } }, 6000);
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
        const pageResponse = await xpGet(embedUrl, { 'User-Agent': XP_UA }, 10000);
        if (!pageResponse || !pageResponse.ok) return [];
        const html = await pageResponse.text();
        const dataUrl = (html.match(/var\s+dataUrl\s*=\s*"([^"]+)"/) || [])[1];
        if (!dataUrl) return [];
        const suburl = (html.match(/var\s+suburl\s*=\s*"([^"]+)"/) || [])[1] || '';
        const pageTitle = ((html.match(/<title>([^<]*)<\/title>/) || [])[1] || '').trim();

        const [sealedResponse, subtitles] = await Promise.all([
            xpGet(XP_SITE + dataUrl, pageHeaders, 10000),
            xpSubtitles(suburl)
        ]);
        if (!sealedResponse || !sealedResponse.ok) return [];
        const servers = await xpOpen(dataUrl, await sealedResponse.text());
        if (!Array.isArray(servers)) return [];

        const wanted = servers.filter(s => s && typeof s.url === 'string' && !XP_SKIP.test(String(s.name || '')));
        // Each source's liveness check starts as soon as its playlist arrives and must finish
        // within the overall budget; xpass itself only sees the (pooled) playlist requests.
        const started = Date.now();
        const pending = [];
        const check = (s) => {
            const budget = Math.max(1500, XP_CHECK_BUDGET_MS - (Date.now() - started));
            let timer;
            return Promise.race([
                xpAlive(s.file, s.kind, xpMediaHeaders(s.file)),
                new Promise(resolve => { timer = setTimeout(() => resolve(false), budget); })
            ]).then(ok => { clearTimeout(timer); return ok ? s : null; });
        };
        await xpPool(wanted, 6, async server => {
            try {
                const response = await xpGet(new URL(server.url, XP_SITE).href, pageHeaders, 5000);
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
        return checked.filter(Boolean).map(s => ({
            name: 'XPass · ' + s.server,
            title: [pageTitle || null, xpQuality(s.label), s.kind === 'mp4' ? 'MP4' : 'HLS'].filter(Boolean).join(' · '),
            url: s.file,
            quality: xpQuality(s.label),
            type: s.kind === 'mp4' ? 'mp4' : 'm3u8',
            headers: xpMediaHeaders(s.file),
            subtitles: s.tracks.length ? s.tracks.concat(subtitles) : subtitles,
            provider: 'XPass',
            // Every listed source passed xpAlive: playlist, variant and first segment were fetched.
            behaviorHints: { morrowCheck: s.kind === 'mp4' ? 'responds' : 'ok' }
        }));
    } catch (_) { return []; }
}

module.exports = { getStreams };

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
var MORROW_NET_CHECK = false; // per provider: network play check on (true) or status/labels only (false)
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
