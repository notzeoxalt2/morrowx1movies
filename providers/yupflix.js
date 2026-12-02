// Yupflix 1.0.0 — yupflix.com / yupflix.org (app API "vapi"), 2026-12.
// Yupflix indexes VegaMovies ("v") and a Bollywood sister library ("r") and
// resolves their V-Cloud / G-Direct hosts server-side into direct files
// (FSL v2 R2 bucket, 10Gbps -> googleusercontent, G-Direct -> googleusercontent).
// Chain: TMDB -> IMDb id -> /vapi/search -> /vapi/t (groups per quality/season)
//   -> /vapi/g (episodes + hosts) -> /vapi/dl (options; needs the yf_pass entry
//   cookie from POST /enter) -> /vapi/go?m=d (302 to the file) -> link check.
// Every returned link is checked with HEAD / 2-byte range, dead ones are dropped.

const YF_BASE = 'https://yupflix.org';
const YF_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';
const YF_TIMEOUT = 10000;
const YF_SOURCES = { v: 'VegaMovies', r: 'Bollywood' };
const YF_HOSTS = ['vcloud', 'gdirect'];
const YF_MAX_GROUPS = 4;

async function yfFetch(url, options, timeoutMs) {
    let timer;
    const ms = timeoutMs || YF_TIMEOUT;
    const opts = Object.assign({ timeoutMs: ms }, options || {});
    opts.headers = Object.assign({ 'User-Agent': YF_UA, Referer: YF_BASE + '/' }, opts.headers || {});
    try {
        return await Promise.race([
            fetch(url, opts),
            new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('timeout')), ms); })
        ]);
    } finally { if (timer !== undefined) clearTimeout(timer); }
}

async function yfJson(path, headers, timeoutMs) {
    const res = await yfFetch(YF_BASE + path, { headers: Object.assign({ Accept: 'application/json' }, headers || {}) }, timeoutMs);
    if (!res.ok) throw new Error('HTTP ' + res.status + ' ' + path);
    return res.json();
}

// The site's "Enter" button POSTs /enter and gets a day-long yf_pass cookie.
// /vapi/dl refuses requests without it.
async function yfPassCookie() {
    try {
        const res = await yfFetch(YF_BASE + '/enter', {
            method: 'POST',
            redirect: 'manual',
            headers: { Origin: 'https://yupflix.com', Referer: 'https://yupflix.com/', 'Content-Type': 'application/x-www-form-urlencoded' },
            body: ''
        }, 8000);
        const raw = (res.headers && res.headers.get && res.headers.get('set-cookie')) || '';
        const m = /yf_pass=([^;,\s]+)/.exec(raw);
        return m ? 'yf_pass=' + m[1] : '';
    } catch (_) { return ''; }
}

function yfNorm(s) {
    return String(s || '').toLowerCase().replace(/\[[^\]]*\]/g, ' ').replace(/&/g, 'and').replace(/[^a-z0-9]+/g, ' ').trim();
}

async function yfTmdb(tmdbId, type) {
    const key = (typeof globalThis.TMDB_API_KEY === 'string' && globalThis.TMDB_API_KEY.trim()) || '439c478a771f35c05022f9feabcca01c';
    const res = await yfFetch('https://api.themoviedb.org/3/' + type + '/' + tmdbId + '?append_to_response=external_ids&api_key=' + encodeURIComponent(key), { headers: { Referer: '' } }, 8000);
    if (!res.ok) return null;
    const d = await res.json();
    const imdb = d.imdb_id || (d.external_ids && d.external_ids.imdb_id) || '';
    const title = d.title || d.name || '';
    const original = d.original_title || d.original_name || '';
    const year = Number(String(d.release_date || d.first_air_date || '').slice(0, 4)) || 0;
    return { imdb, title, original, year };
}

// Find Yupflix titles for this IMDb id (falls back to exact title + year when the
// listing carries no IMDb id), then confirm each with /vapi/t.
async function yfFindTitles(meta, type) {
    const kind = type === 'tv' ? 'series' : 'movie';
    const queries = [meta.title];
    if (meta.original && yfNorm(meta.original) !== yfNorm(meta.title) && /^[\x00-\x7f]+$/.test(meta.original)) queries.push(meta.original);
    const results = await Promise.all(queries.map(q => yfJson('/vapi/search?q=' + encodeURIComponent(q) + '&page=1', null, 9000).catch(() => null)));
    const wanted = yfNorm(meta.title);
    const seen = {};
    const picks = [];
    for (const r of results) {
        for (const it of (r && r.items) || []) {
            if (!it || it.kind !== kind || seen[it.id]) continue;
            const imdbOk = meta.imdb && it.imdb === meta.imdb;
            const nameOk = !it.imdb && yfNorm(it.title) === wanted && (kind === 'series' || !meta.year || !it.year || Math.abs(it.year - meta.year) <= 1);
            if (!imdbOk && !nameOk) continue;
            seen[it.id] = true;
            picks.push(it);
        }
    }
    const titles = await Promise.all(picks.slice(0, 4).map(async it => {
        try {
            const t = await yfJson('/vapi/t?c=' + encodeURIComponent(it.id), null, 10000);
            if (meta.imdb && t.imdb && t.imdb !== meta.imdb) return null;
            if (kind === 'movie' && meta.year && t.year && Math.abs(Number(t.year) - meta.year) > 1) return null;
            t.__id = it.id;
            return t;
        } catch (_) { return null; }
    }));
    return titles.filter(Boolean);
}

function yfLooksLikeVideo(res) {
    if (!res || !(res.status === 200 || res.status === 206)) return false;
    const ct = String((res.headers && res.headers.get && res.headers.get('content-type')) || '').toLowerCase();
    return !/text\/|json|html/.test(ct);
}

// HEAD first, then a 2-byte ranged GET when HEAD is inconclusive.
// (R2 presigned FSL links are signed for GET only, so HEAD 403 is not final.)
async function yfCheckLink(url) {
    try {
        const head = await yfFetch(url, { method: 'HEAD', headers: { Referer: '' } }, 7000);
        if (yfLooksLikeVideo(head)) return true;
        if (head && (head.status === 404 || head.status === 410)) return false;
    } catch (_) { /* fall through */ }
    try {
        const get = await yfFetch(url, { headers: { Referer: '', Range: 'bytes=0-1' } }, 7000);
        return yfLooksLikeVideo(get);
    } catch (_) { return false; }
}

// /vapi/go?m=d answers 302 to the real file.
async function yfResolveGo(optionKey) {
    const res = await yfFetch(YF_BASE + '/vapi/go?k=' + encodeURIComponent(optionKey) + '&m=d', { redirect: 'manual' }, 15000);
    const loc = res.headers && res.headers.get && res.headers.get('location');
    if (loc && /^https?:\/\//i.test(loc)) return loc;
    if (res.url && res.url.indexOf(YF_BASE) !== 0 && /^https?:\/\//i.test(res.url)) return res.url;
    return '';
}

// One host entry -> /vapi/dl options -> resolved, checked file links.
async function yfHostLinks(host, t, g, dlHeaders) {
    const dl = await yfJson('/vapi/dl?k=' + encodeURIComponent(host.k), dlHeaders, 20000);
    // "direct" options redirect to the file; the Pixeldrain "page" option
    // redirects to pixeldrain.dev/u/<id>, whose file API is directly playable.
    const opts = ((dl && dl.options) || []).filter(o => o && o.k && (o.kind === 'direct' || o.id === 'pixel'));
    return (await Promise.all(opts.map(async o => {
        try {
            let url = await yfResolveGo(o.k);
            const pd = /pixeldrain\.[a-z]+\/u\/([A-Za-z0-9]+)/i.exec(url || '');
            if (pd) url = 'https://pixeldrain.dev/api/file/' + pd[1] + '?download';
            else if (o.kind !== 'direct') return null;
            if (!url || !(await yfCheckLink(url))) return null;
            return { t, g, file: dl.file || '', size: dl.size || g.size || '', server: o.name || o.id, url };
        } catch (_) { return null; }
    }))).filter(Boolean);
}

function yfQuality(text) {
    const s = String(text || '');
    if (/2160p|\b4k\b/i.test(s)) return '2160p';
    const m = /(1080|720|576|480|360)p/i.exec(s);
    return m ? m[1] + 'p' : 'Unknown';
}

async function getStreams(id, mediaType, season, episode) {
    const type = mediaType === 'movie' ? 'movie' : (mediaType === 'tv' || mediaType === 'series') ? 'tv' : null;
    const tmdbId = String(id || '').replace(/^tmdb:/, '');
    if (!type || !/^\d+$/.test(tmdbId)) return [];
    season = Number(season); episode = Number(episode);
    if (type === 'tv' && (!(season >= 1) || !(episode >= 1))) return [];

    try {
        const [meta, cookie] = await Promise.all([yfTmdb(tmdbId, type).catch(() => null), yfPassCookie()]);
        if (!meta || !meta.title) return [];
        const titles = await yfFindTitles(meta, type);
        if (!titles.length) return [];

        // One job per quality group (and per season for series).
        const jobs = [];
        for (const t of titles) {
            for (const g of t.groups || []) {
                if (!g || !g.k) continue;
                if (type === 'tv' && Number(g.season) !== season) continue;
                if (type === 'movie' && g.season != null && g.season !== '') continue;
                jobs.push({ t, g });
            }
        }
        // /vapi/dl is rate-limited ("429 slow down"): keep to a handful of groups,
        // highest quality first, and one host per group.
        const qRank = g => { const q = yfQuality(g.quality || g.head); return q === '2160p' ? 2160 : parseInt(q, 10) || 0; };
        jobs.sort((a, b) => qRank(b.g) - qRank(a.g));
        jobs.splice(YF_MAX_GROUPS);

        const dlHeaders = cookie ? { Cookie: cookie } : {};
        let throttled = false;
        const found = await Promise.all(jobs.map(async ({ t, g }) => {
            try {
                const eps = await yfJson('/vapi/g?k=' + encodeURIComponent(g.k), null, 12000);
                const items = (eps && eps.items) || [];
                const item = type === 'tv'
                    ? items.find(i => Number(i.ep) === episode)
                    : (items.find(i => i.ep === null) || items[0]);
                if (!item) return [];
                // V-Cloud (FSL v2 / 10Gbps / Pixeldrain) first; G-Direct only if that yields nothing.
                const hosts = (item.hosts || []).filter(h => YF_HOSTS.indexOf(h.id) !== -1)
                    .sort((a, b) => YF_HOSTS.indexOf(a.id) - YF_HOSTS.indexOf(b.id));
                for (const h of hosts) {
                    if (throttled) break;
                    const links = await yfHostLinks(h, t, g, dlHeaders).catch(err => {
                        if (/HTTP 429/.test(String(err && err.message))) throttled = true;
                        return [];
                    });
                    if (links.length) return links;
                }
                return [];
            } catch (_) { return []; }
        }));

        const seenUrl = {};
        const streams = [];
        for (const r of [].concat.apply([], found)) {
            if (seenUrl[r.url]) continue;
            seenUrl[r.url] = true;
            const source = YF_SOURCES[r.t.src] || 'Yupflix';
            const quality = yfQuality(r.g.quality || r.g.head);
            const head = r.g.head || r.t.full || r.t.title;
            const epTag = type === 'tv' ? ' · S' + season + 'E' + episode : '';
            streams.push({
                name: 'Yupflix · ' + source + ' · ' + quality,
                title: (r.file || head) + epTag + '\n' + r.server + (r.size ? ' · ' + r.size : '') + '\n' + head,
                url: r.url,
                quality,
                type: /\.mp4(\?|$)/i.test(r.url) ? 'mp4' : 'mkv',
                provider: 'Yupflix',
                headers: { 'User-Agent': YF_UA },
                subtitles: []
            });
        }
        const rank = q => q === '2160p' ? 2160 : parseInt(q, 10) || 0;
        streams.sort((a, b) => rank(b.quality) - rank(a.quality));
        return streams;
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
