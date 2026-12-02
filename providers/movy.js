// Movy 1.0.0 (2026-12) — movy.sx, whose player backend is Vidy (www.vidy.st) / api.wecollege.net.
// Flow (ported from the vidy.st player bundle):
//   1. GET  api.wecollege.net/seed?mediaId=<tmdbId>           -> { seed, ttlMs }  (one seed per lookup;
//      the endpoint is rate limited, so it is fetched once and shared by every server)
//   2. GET  api.wecollege.net/<server>/sources?title=..&enc=2&seed=<seed>  -> base64url ciphertext
//   3. XOR with a keystream derived from (seed, tmdbId); plaintext = "mvm1" + JSON {sources, subtitles}.
// Each server is a city name (Miami, Boise, ... ). Media hosts mostly need the vidy.st Referer/Origin;
// a few (vimeos) refuse it, so every link is checked with and without it and only working, full-length
// links are returned.
const MOVY_API = 'https://api.wecollege.net';
const MOVY_SITE = 'https://www.vidy.st';
const MOVY_HEADERS = { Referer: MOVY_SITE + '/', Origin: MOVY_SITE };
const MOVY_TMDB_KEY = '439c478a771f35c05022f9feabcca01c';
const MOVY_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

// name, API path, audio language, optional quality filter (the API mixes languages on some servers).
const MOVY_SERVERS = [
    { name: 'Miami', path: 'miami', lang: 'en' },
    { name: 'Boise', path: 'boise', lang: 'en' },
    { name: 'Nashville', path: 'nashville', lang: 'en', altTitle: true },
    { name: 'Chicago', path: 'chicago', lang: 'en', altTitle: true },
    { name: 'Vegas', path: 'vegas', lang: 'en' },
    { name: 'Reno', path: 'reno', lang: 'en' },
    { name: 'Oakland', path: 'oakland', lang: 'en' },
    { name: 'Seattle', path: 'seattle', lang: 'en' },
    { name: 'Phoenix', path: 'phoenix', lang: 'en' },
    { name: 'Atlanta', path: 'atlanta', lang: 'en' },
    { name: 'Portland', path: 'portland', lang: 'en' },
    { name: 'Austin', path: 'austin', lang: 'en', onlyQuality: 'English' },
    { name: 'Munich', path: 'munich', lang: 'de', extra: { language: 'german' } },
    { name: 'Berlin', path: 'berlin', lang: 'de' },
    { name: 'Paris', path: 'paris', lang: 'fr' },
    { name: 'Delhi', path: 'delhi', lang: 'hi', onlyQuality: 'Hindi' },
    { name: 'Cancun', path: 'cancun', lang: 'es' }
];
const MOVY_LANG_NAMES = { en: '', de: 'German', fr: 'French', hi: 'Hindi', es: 'Spanish' };

async function movyFetch(url, options, timeoutMs) {
    let timer;
    try {
        return await Promise.race([
            fetch(url, Object.assign({ timeoutMs: timeoutMs }, options || {})),
            new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Movy request timed out')), timeoutMs); })
        ]);
    } finally { if (timer !== undefined) clearTimeout(timer); }
}

async function movyJson(url, headers, timeoutMs) {
    const response = await movyFetch(url, { headers: Object.assign({ 'User-Agent': MOVY_UA, Accept: 'application/json' }, headers || {}) }, timeoutMs);
    if (!response.ok) throw new Error('Movy HTTP ' + response.status);
    return response.json();
}

// ---- stream cipher (port of the vidy.st player's decodeSources) ----
const MOVY_K = [1116352408, 1899447441, 3049323471, 3921009573, 961987163, 1508970993, 2453635748, 2870763221,
    3624381080, 310598401, 607225278, 1426881987, 1925078388, 2162078206, 2614888103, 3248222580];
const MOVY_MAGIC = [109, 118, 109, 49]; // "mvm1"

function movyMix(e) {
    e >>>= 0; e ^= e >>> 16; e = Math.imul(e, 2246822507) >>> 0; e ^= e >>> 13; e = Math.imul(e, 3266489909) >>> 0;
    return (e ^ (e >>> 16)) >>> 0;
}
function movyRotl(e, t) { e >>>= 0; t &= 31; return t === 0 ? e : ((e << t) | (e >>> (32 - t))) >>> 0; }

function movyKeyState(seed, mediaId) {
    // The player also has an RC4-style branch for odd-length seeds, but its selector (n*(n+1) odd)
    // can never be true, so only this branch is ever used.
    let h = 2166136261;
    for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619) >>> 0;
    const table = new Array(61);
    let s = movyMix(movyMix(h) ^ movyMix(((mediaId >>> 0) ^ 2654435769) >>> 0)) >>> 0;
    for (let e = 0; e < 8; e++) {
        const t = s % 61;
        s = movyRotl((s + 2654435769) >>> 0, 7 + (7 & e));
        table[t] = (s ^ movyMix(s)) >>> 0;
        s = movyMix((s + t) >>> 0);
    }
    return { table: table, acc: movyMix(2779096485 ^ s) >>> 0 };
}

function movyNextWord(state, counter) {
    const table = state.table;
    let n = state.acc;
    const d = n % 61;
    const present = 0 - Number(d in table);
    const i = table[d] >>> 0;
    const s = (i ^ (Math.imul(2654435769, counter + 1) >>> 0)) >>> 0;
    let l = (((n ^ s) >>> 0) | ((n & s & present) >>> 0)) >>> 0;
    l = (movyRotl((l + n) >>> 0, 31 & d) ^ movyRotl(n, 31 & Math.imul(d, 7))) >>> 0;
    n = movyMix((l + 2654435769) >>> 0);
    table[d] = n >>> 0;
    state.acc = n;
    return n >>> 0;
}

function movyUtf8(bytes) {
    let out = '';
    for (let i = 0; i < bytes.length;) {
        const b = bytes[i++];
        let cp;
        if (b < 0x80) cp = b;
        else if (b < 0xE0) cp = ((b & 0x1F) << 6) | (bytes[i++] & 0x3F);
        else if (b < 0xF0) cp = ((b & 0x0F) << 12) | ((bytes[i++] & 0x3F) << 6) | (bytes[i++] & 0x3F);
        else cp = ((b & 0x07) << 18) | ((bytes[i++] & 0x3F) << 12) | ((bytes[i++] & 0x3F) << 6) | (bytes[i++] & 0x3F);
        if (cp > 0xFFFF) { cp -= 0x10000; out += String.fromCharCode(0xD800 + (cp >> 10), 0xDC00 + (cp & 0x3FF)); }
        else out += String.fromCharCode(cp);
    }
    return out;
}

function movyDecode(body, seed, mediaId) {
    const b64 = String(body).trim().replace(/-/g, '+').replace(/_/g, '/');
    const raw = atob(b64 + '==='.slice((b64.length + 3) % 4));
    const bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    const state = movyKeyState(seed, mediaId);
    let counter = 0;
    for (let e = 0; e < bytes.length;) {
        const w = movyNextWord(state, counter++);
        bytes[e] ^= w & 255; e++;
        if (e < bytes.length) { bytes[e] ^= (w >>> 8) & 255; e++; }
        if (e < bytes.length) { bytes[e] ^= (w >>> 16) & 255; e++; }
        if (e < bytes.length) { bytes[e] ^= (w >>> 24) & 255; e++; }
    }
    for (let i = 0; i < MOVY_MAGIC.length; i++) if (bytes[i] !== MOVY_MAGIC[i]) throw new Error('Movy: bad seed or payload');
    return JSON.parse(movyUtf8(bytes.subarray(MOVY_MAGIC.length)));
}

// ---- link checking ----
function movyResolve(base, ref) {
    try { return new URL(ref, base).toString(); } catch (_) { return ref; }
}

async function movyText(response, timeoutMs) {
    let timer;
    try {
        return await Promise.race([
            response.text(),
            new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Movy body timed out')), timeoutMs); })
        ]);
    } finally { if (timer !== undefined) clearTimeout(timer); }
}

// Returns the playable duration in seconds (0 when it cannot be determined but the link answers),
// or -1 when the link is dead.
async function movyProbe(url, headers) {
    try {
        // Ask for a small range first: the runtime buffers whole bodies, and some servers hand out
        // extension-less progressive files (e.g. mbph.../mp4/...) that must not be downloaded.
        let response = await movyFetch(url, { headers: Object.assign({ 'User-Agent': MOVY_UA, Range: 'bytes=0-4095' }, headers) }, 8000);
        if (!response.ok) return { duration: -1 };
        const contentType = String(response.headers.get('content-type') || '').toLowerCase();
        if (/^video\/|octet-stream|matroska/.test(contentType) && !/mpegurl|dash/.test(contentType)) return { duration: 0, type: /matroska/.test(contentType) ? 'mkv' : 'mp4' };
        let text = (await movyText(response, 8000)).replace(/^﻿/, '').trimStart();
        if (response.status === 206 && (text.startsWith('#EXTM3U') || text.startsWith('<'))) {
            // A manifest cut by the range: fetch it whole.
            response = await movyFetch(url, { headers: Object.assign({ 'User-Agent': MOVY_UA }, headers) }, 8000);
            if (!response.ok) return { duration: -1 };
            text = (await movyText(response, 8000)).replace(/^﻿/, '').trimStart();
        }
        if (text.startsWith('<?xml') || text.startsWith('<MPD')) {
            const m = text.match(/mediaPresentationDuration="PT(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)S)?"/);
            if (!m) return { duration: 0, type: 'mpd' };
            return { duration: Number(m[1] || 0) * 3600 + Number(m[2] || 0) * 60 + Number(m[3] || 0), type: 'mpd' };
        }
        if (!text.startsWith('#EXTM3U')) return { duration: -1 };
        let playlist = text, playlistUrl = url;
        if (/#EXT-X-STREAM-INF/.test(text)) {
            const lines = text.split(/\r?\n/);
            const idx = lines.findIndex(line => line.startsWith('#EXT-X-STREAM-INF'));
            const variant = idx >= 0 ? lines.slice(idx + 1).find(line => line.trim() && !line.startsWith('#')) : null;
            if (!variant) return { duration: 0, type: 'm3u8' };
            playlistUrl = movyResolve(url, variant.trim());
            const vr = await movyFetch(playlistUrl, { headers: Object.assign({ 'User-Agent': MOVY_UA }, headers) }, 8000);
            if (!vr.ok) return { duration: -1 };
            playlist = await movyText(vr, 8000);
        }
        let total = 0;
        const re = /#EXTINF:([\d.]+)/g;
        let m;
        while ((m = re.exec(playlist))) total += Number(m[1]);
        return { duration: total, type: 'm3u8' };
    } catch (_) { return { duration: -1 }; }
}

async function movyCheck(url, minSeconds) {
    if (/\.mp4(\?|$)/i.test(url)) {
        for (const headers of [MOVY_HEADERS, {}]) {
            try {
                const r = await movyFetch(url, { headers: Object.assign({ 'User-Agent': MOVY_UA, Range: 'bytes=0-1' }, headers) }, 8000);
                if (r.status === 200 || r.status === 206) return { headers: headers, type: 'mp4' };
            } catch (_) {}
        }
        return null;
    }
    for (const headers of [MOVY_HEADERS, {}]) {
        const probe = await movyProbe(url, headers);
        if (probe.duration < 0) continue;
        // A short VOD playlist is a truncated/wrong file (seen on some servers): reject it.
        if (probe.duration > 0 && probe.duration < minSeconds) return null;
        return { headers: headers, type: probe.type || 'm3u8', duration: probe.duration };
    }
    return null;
}

function movyQuality(value) {
    const match = String(value || '').match(/(2160|1440|1080|720|480|360)p?/i);
    if (match) return match[1] + 'p';
    return /4k/i.test(String(value)) ? '2160p' : 'Auto';
}

async function getStreams(id, mediaType, season, episode) {
    const type = mediaType === 'movie' ? 'movie' : (mediaType === 'tv' || mediaType === 'series') ? 'tv' : null;
    const tmdbId = String(id || '').replace(/^tmdb:/, '');
    if (!type || !/^\d+$/.test(tmdbId)) return [];
    season = Number(season); episode = Number(episode);
    if (type === 'tv' && (!(season >= 1) || !(episode >= 1))) return [];
    const key = (typeof globalThis.TMDB_API_KEY === 'string' && globalThis.TMDB_API_KEY.trim()) || MOVY_TMDB_KEY;

    try {
        const tmdbBase = 'https://api.themoviedb.org/3/' + type + '/' + tmdbId;
        const [detail, ep, seedBody] = await Promise.all([
            movyJson(tmdbBase + '?api_key=' + key + (type === 'tv' ? '&append_to_response=external_ids' : ''), null, 10000),
            type === 'tv' ? movyJson(tmdbBase + '/season/' + season + '/episode/' + episode + '?api_key=' + key, null, 10000).catch(() => null) : null,
            movyJson(MOVY_API + '/seed?mediaId=' + tmdbId, MOVY_HEADERS, 10000)
        ]);
        const seed = seedBody && seedBody.seed;
        if (!seed) return [];
        const title = String(detail.title || detail.name || '');
        const originalTitle = String(detail.original_title || detail.original_name || '');
        const year = String(detail.release_date || detail.first_air_date || '').slice(0, 4);
        const imdbId = type === 'tv' ? (detail.external_ids && detail.external_ids.imdb_id) || '' : detail.imdb_id || '';
        if (!title) return [];
        const runtime = Number(type === 'movie' ? detail.runtime : (ep && ep.runtime) || (detail.episode_run_time || [])[0]) || 0;
        const minSeconds = Math.max(type === 'movie' ? 40 * 60 : 15 * 60, runtime * 60 * 0.75);
        const displayTitle = title + (year ? ' (' + year + ')' : '')
            + (type === 'tv' ? ' · S' + String(season).padStart(2, '0') + 'E' + String(episode).padStart(2, '0') + (ep && ep.name ? ' ' + ep.name : '') : '');

        const perServer = await Promise.all(MOVY_SERVERS.map(async server => {
            const params = {
                // The player URI-encodes the title itself before the query string encodes it again.
                title: encodeURIComponent(title), mediaType: type, year: year,
                episodeId: String(type === 'tv' ? episode : 1), seasonId: String(type === 'tv' ? season : 1),
                tmdbId: tmdbId, imdbId: imdbId, enc: '2', seed: seed
            };
            if (type === 'tv' && detail.number_of_seasons) params.totalSeasons = String(detail.number_of_seasons);
            if (server.altTitle && originalTitle && originalTitle !== title) params.altTitle = encodeURIComponent(originalTitle);
            Object.assign(params, server.extra || {});
            const query = Object.keys(params).map(k => k + '=' + encodeURIComponent(params[k])).join('&');
            try {
                const response = await movyFetch(MOVY_API + '/' + server.path + '/sources?' + query,
                    { headers: Object.assign({ 'User-Agent': MOVY_UA, Accept: 'application/json' }, MOVY_HEADERS) }, 9000);
                if (!response.ok) return [];
                let body = await movyText(response, 10000);
                try { const parsed = JSON.parse(body); if (typeof parsed !== 'string') return []; body = parsed; } catch (_) {}
                const data = movyDecode(body, seed, Number(tmdbId));
                let sources = (Array.isArray(data.sources) ? data.sources : []).filter(src => src && /^https?:\/\//i.test(String(src.url || '')));
                if (server.onlyQuality) sources = sources.filter(src => src.quality === server.onlyQuality);
                // Miami/Boise list every rendition of one master; prefer the master playlist.
                if (data.playlist && /^https?:\/\//i.test(data.playlist) && sources.length > 1) {
                    const best = sources.map(src => movyQuality(src.quality)).sort((a, b) => parseInt(b) - parseInt(a))[0];
                    sources = [{ url: data.playlist, quality: best === '2160p' ? '2160p' : best }];
                }
                const subtitles = (Array.isArray(data.subtitles) ? data.subtitles : [])
                    .filter(track => track && /^https?:\/\//i.test(String(track.url || '')))
                    .map(track => ({ url: track.url, language: track.lang || track.language || 'und', name: track.language || track.lang || 'Subtitle', headers: Object.assign({}, MOVY_HEADERS) }));
                const checked = await Promise.all(sources.map(async src => {
                    const ok = await movyCheck(src.url, minSeconds);
                    if (!ok) return null;
                    const quality = movyQuality(src.quality);
                    const hostLabel = quality === 'Auto' && src.quality && !/auto/i.test(src.quality) ? String(src.quality) : '';
                    const langName = MOVY_LANG_NAMES[server.lang];
                    return {
                        name: 'Movy · ' + server.name + (hostLabel ? ' · ' + hostLabel : '') + (langName ? ' · ' + langName : ''),
                        title: displayTitle,
                        url: src.url,
                        quality: quality,
                        type: ok.type,
                        language: server.lang,
                        headers: Object.assign({}, ok.headers),
                        subtitles: subtitles,
                        provider: 'Movy'
                    };
                }));
                return checked.filter(Boolean);
            } catch (_) { return []; }
        }));

        const seen = new Set();
        return [].concat.apply([], perServer).filter(stream => !seen.has(stream.url) && seen.add(stream.url));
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
