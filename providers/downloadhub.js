// DownloadHub (d6.downloadhub.tw) — Hindi + Hollywood dual-audio movies & web series.
// Built 2026-12 for Morrow (QuickJS provider runtime).
//
// Flow: /search/<q>/ -> post page. Download buttons carry a `data-linkid` that the site
// POSTs to /wp-admin/admin-ajax.php (action=dh_open_link); the 302 reply's `u=` query is
// the base64 of the real destination. Kept destinations: "G Drive Link" -> DriveHub file page
// -> its plain HubCloud link -> worker/10Gbps/Pixeldrain files; direct HubCloud links; and
// the site's earnvids-style stream host dhubstream.lol/file/<code> (packed JWPlayer ->
// master.m3u8 + subtitle tracks). Dropped, never opened: links.linkshub.fun (ad-shortener),
// the timer-gated "Direct Link (Fast)" file pages and other link lockers.
// (2026-12, v1.0.3: Watch buttons moved to the shortener; DriveHub/HubCloud added.)
// --- Morrow: hedged fetch (shared snippet, keep identical across providers) ---
// The app runs ~50 providers at once, so extra connections congest the user's line.
// Only TMDB is hedged: a second attempt goes to api.tmdb.org if the first has not answered
// within 2.5 s; TMDB answers are cached per URL. Any other GET/HEAD is sent once, and retried
// once only when the connection failed outright within 1.5 s (refused/reset, not a timeout).
// Media, segment and link-check requests are never duplicated.
var fetch = (function (base) {
  if (typeof base !== "function" || base.__morrowHedged) return base;
  var HEDGE_MS = 2500;
  var TMDB_RE = /^https:\/\/api\.themoviedb\.org\//i;
  var tmdbCache = {};
  function once(url, options) {
    var t0 = Date.now();
    var p;
    try { p = Promise.resolve(base(url, options)); } catch (e) { p = Promise.reject(e); }
    return p.then(function (res) {
      var quickFail = res && !res.status && Date.now() - t0 < 1500 && !/time/i.test(String(res.statusText || ""));
      return quickFail ? Promise.resolve(base(url, options)).catch(function () { return res; }) : res;
    }, function (err) {
      if (Date.now() - t0 < 1500) return base(url, options);
      throw err;
    });
  }
  var hedged = function (url, options) {
    var method = String((options && options.method) || "GET").toUpperCase();
    if ((method !== "GET" && method !== "HEAD") || (options && (options.body || options.noHedge))) return base(url, options);
    var u = String(url);
    if (!(TMDB_RE.test(u) && method === "GET")) return once(url, options);
    var hit = tmdbCache[u];
    if (hit && Date.now() - hit.at < 30 * 60 * 1000) return Promise.resolve(typeof hit.res.clone === "function" ? hit.res.clone() : hit.res);
    options = Object.assign({}, options || {});
    options.timeoutMs = Math.min(Number(options.timeoutMs) || 6000, 6000);
    var alt = u.replace(TMDB_RE, "https://api.tmdb.org/");
    return new Promise(function (resolve, reject) {
      var started = 0, settled = 0, done = false, answer = null, lastErr = null, timer = null;
      function win(res) {
        done = true;
        clearTimeout(timer);
        // Stream-bodied responses can be read once: keep a clone for later readers.
        if (res.status === 200) tmdbCache[u] = { at: Date.now(), res: typeof res.clone === "function" ? res.clone() : res };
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
        if (res && (!answer || (!answer.status && res.status))) answer = res;
        if (!res) lastErr = err;
        if (started < 2) {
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

const PROVIDER = 'DownloadHub';
const SITE = 'https://d6.downloadhub.tw';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const TMDB_KEY_FALLBACK = '439c478a771f35c05022f9feabcca01c';
const REQUEST_TIMEOUT_MS = 10000;
const CHECK_TIMEOUT_MS = 7000;
const LINK_TIMEOUT_MS = 3000;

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

function absUrl(href, base) {
    try { return new URL(decodeHtml(href), base).toString(); } catch (e) { return ''; }
}

function b64decode(s) {
    try {
        let t = String(s || '').replace(/-/g, '+').replace(/_/g, '/').replace(/\s+/g, '');
        while (t.length % 4) t += '=';
        return atob(t);
    } catch (e) { return ''; }
}

function normTitle(s) {
    return decodeHtml(String(s || '')).toLowerCase()
        .replace(/&/g, ' and ').replace(/['’`]/g, '')
        .replace(/[^a-z0-9]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function titleMatches(wanted, candidate) {
    const w = normTitle(wanted).replace(/^the /, '');
    const c = normTitle(candidate).replace(/^(download|watch) /, '').replace(/^the /, '');
    if (!w || !c) return false;
    if (c === w) return true;
    if (c.indexOf(w + ' ') !== 0) return false;
    const rest = c.slice(w.length + 1);
    return /^(19|20)\d{2}\b|^(season|s\d|series|hindi|dual|multi|full|web|movie|tv|complete|all|part|hq|hdrip|webrip|\d{3,4}p)/.test(rest);
}

function parseQuality(s) {
    const t = String(s || '').toLowerCase();
    if (/2160p|\b4k\b|uhd/.test(t)) return '2160p';
    if (/1080p/.test(t)) return '1080p';
    if (/720p/.test(t)) return '720p';
    if (/480p/.test(t)) return '480p';
    if (/360p/.test(t)) return '360p';
    return 'Unknown';
}

function qualityRank(q) { return { '2160p': 5, '1080p': 4, '720p': 3, '480p': 2, '360p': 1 }[q] || 0; }

function pad2(n) { return String(n).padStart(2, '0'); }

function languageCode(label) {
    const s = String(label || '').toLowerCase();
    if (/\bhindi\b|_hin\b|\bhin\b/.test(s)) return 'hi';
    if (/english|_eng\b|\beng\b/.test(s)) return 'en';
    if (/tamil|_tam\b/.test(s)) return 'ta';
    if (/telugu|_tel\b/.test(s)) return 'te';
    if (/malayalam|_mal\b/.test(s)) return 'ml';
    return 'und';
}

async function getTmdb(tmdbId, type) {
    const key = (typeof globalThis !== 'undefined' && typeof globalThis.TMDB_API_KEY === 'string' && globalThis.TMDB_API_KEY.trim()) || TMDB_KEY_FALLBACK;
    const kind = type === 'movie' ? 'movie' : 'tv';
    const data = await getJson('https://api.themoviedb.org/3/' + kind + '/' + encodeURIComponent(tmdbId) +
        '?api_key=' + key + '&append_to_response=external_ids', {}, 8000);
    if (!data || !(data.title || data.name)) return null;
    const date = kind === 'movie' ? data.release_date : data.first_air_date;
    return {
        title: kind === 'movie' ? data.title : data.name,
        originalTitle: data.original_title || data.original_name || '',
        year: date ? Number(String(date).slice(0, 4)) : 0
    };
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

// Dean Edwards p,a,c,k,e,d unpacker (pure string substitution).
function unpackPacked(html) {
    const m = String(html).match(/\}\('([\s\S]*?)',\s*(\d+),\s*(\d+),\s*'([\s\S]*?)'\.split\('\|'\)/);
    if (!m) return '';
    const payload = m[1].replace(/\\'/g, "'").replace(/\\\\/g, '\\');
    const radix = Number(m[2]);
    const words = m[4].split('|');
    const toBase = (n) => { let r = ''; while (n > 0) { const d = n % radix; r = (d > 35 ? String.fromCharCode(d + 29) : d.toString(36)) + r; n = Math.floor(n / radix); } return r || '0'; };
    const dict = {};
    const count = Number(m[3]);
    for (let i = 0; i < count; i++) { const k = toBase(i); dict[k] = words[i] || k; }
    return payload.replace(/\b\w+\b/g, (w) => Object.prototype.hasOwnProperty.call(dict, w) ? dict[w] : w);
}

// ---------------------------------------------------------------------------
// Resolve the admin-ajax token into the real destination URL (no shortener hop).
async function resolveLinkId(linkid, retried) {
    try {
        const body = 'action=dh_open_link&linkid=' + encodeURIComponent(linkid);
        const res = await httpFetch(SITE + '/wp-admin/admin-ajax.php', {
            method: 'POST', redirect: 'manual',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded', Referer: SITE + '/' },
            body
        }, LINK_TIMEOUT_MS);
        // The site sometimes leaves one of a burst of calls unanswered: send it once more.
        if ((!res || !res.status) && !retried) return resolveLinkId(linkid, true);
        const loc = res && res.headers && res.headers.get && res.headers.get('location');
        if (!loc) return '';
        const u = loc.match(/[?&]u=([^&]+)/);
        if (!u) return '';
        let raw = u[1];
        try { raw = decodeURIComponent(raw); } catch (e) {}
        const url = b64decode(raw);
        return /^https?:\/\//.test(url) ? url : '';
    } catch (e) { return retried ? '' : resolveLinkId(linkid, true); }
}

// Runs fn over items with at most `limit` calls in flight (the site stalls big bursts of ajax calls).
async function mapLimit(items, limit, fn) {
    const out = new Array(items.length);
    let next = 0;
    async function worker() { while (next < items.length) { const i = next++; out[i] = await fn(items[i]); } }
    await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
    return out;
}

// dhubstream.lol/file/<code> (earnvids clone): packed JWPlayer -> links.hls2 (m3u8) + vtt tracks.
async function resolveDhubStream(url) {
    const html = await getText(url, { Referer: SITE + '/' }, REQUEST_TIMEOUT_MS);
    if (!html) return null;
    const code = unpackPacked(html);
    const combined = html + '\n' + code;
    let m3u8 = '';
    const links = combined.match(/links\s*=\s*(\{[^}]*\})/);
    if (links) {
        try {
            const obj = JSON.parse(links[1]);
            // hls2 is the .m3u8 master; hls3/hls4 are master.txt mirrors on other CDNs.
            m3u8 = obj.hls2 || obj.hls4 || obj.hls3 || '';
        } catch (e) {}
    }
    if (!m3u8) {
        const f = combined.match(/file\s*:\s*["']([^"']+\.m3u8[^"']*)["']/);
        if (f) m3u8 = f[1];
    }
    if (!m3u8 || !/\.m3u8|master\.txt/.test(m3u8)) return null;
    let origin = 'https://dhubstream.lol';
    try { origin = new URL(url).origin; } catch (e) {}
    const headers = { Referer: origin + '/', Origin: origin, 'User-Agent': UA };
    const subtitles = [];
    const tr = /file\s*:\s*["']([^"']+\.(?:vtt|srt)[^"']*)["']\s*,\s*label\s*:\s*["']([^"']*)["']/gi;
    let s;
    while ((s = tr.exec(combined)) !== null) {
        if (/get_slides|thumbnail/i.test(s[1])) continue;
        const u = absUrl(s[1], origin);
        if (!/^https?:/.test(u)) continue;
        subtitles.push({ url: u, language: languageCode(s[2] + ' ' + s[1]), name: s[2] || 'Subtitle', headers });
    }
    const title = stripTags((html.match(/<title>([^<]*)<\/title>/i) || [])[1] || '');
    return { url: absUrl(m3u8, origin), headers, subtitles, title };
}

// --- File hosts behind the download buttons ------------------------------------
// DriveHub (drivehub.*/file/<n>) pages carry a plain link to the same file on HubCloud.
// HubCloud: drive page -> gamerxyt hubcloud.php -> "Download File" (direct worker mirror),
// "Server : 10Gbps" (redirects to a generated Google file) and Pixeldrain buttons.
function parseSize(s) {
    const m = String(s || '').match(/(\d+(?:\.\d+)?)\s*(GB|MB)/i);
    return m ? m[1] + ' ' + m[2].toUpperCase() : '';
}

async function redirectTarget(url, headers, timeoutMs) {
    try {
        const res = await httpFetch(url, { redirect: 'manual', headers: headers || {} }, timeoutMs || CHECK_TIMEOUT_MS);
        const loc = res && res.headers && res.headers.get && res.headers.get('location');
        return loc ? new URL(loc, url).toString() : '';
    } catch (e) { return ''; }
}

function isDirectHost(url) {
    return /(\.r2\.cloudflarestorage\.com|\.r2\.dev|\.workers\.dev|googleusercontent\.com|pixeldrain\.[a-z]+\/api\/file)/i.test(url);
}

async function resolvePixeldrain(href) {
    const m = String(href).match(/pixeldrain\.[a-z]+\/(?:u|api\/file)\/([A-Za-z0-9]+)/i);
    if (!m) return null;
    const info = await getJson('https://pixeldrain.dev/api/file/' + m[1] + '/info', {}, 5000);
    if (!info || !info.id) return null;
    return { url: 'https://pixeldrain.dev/api/file/' + m[1] + '?download', server: 'Pixeldrain', fileName: info.name || '', size: info.size ? (info.size / 1073741824).toFixed(2) + ' GB' : '' };
}

// "10Gbps": two or three redirects end in a ?link=<googleusercontent> URL. Capped at 4 s.
async function resolveTenGbps(url) {
    const walk = (async () => {
        let current = url;
        for (let hop = 0; hop < 5; hop++) {
            const next = await redirectTarget(current, { Referer: 'https://hubcloud.mov/' }, 4000);
            if (!next) break;
            const m = next.match(/[?&](?:link|url)=([^&]+)/);
            if (m) {
                let direct = m[1];
                try { direct = decodeURIComponent(direct); } catch (e) {}
                if (/^https?:\/\//.test(direct)) return direct;
            }
            if (/googleusercontent\.com/i.test(next)) return next;
            current = next;
        }
        return null;
    })();
    let timer;
    return Promise.race([walk, new Promise((resolve) => { timer = setTimeout(() => resolve(null), 4000); })])
        .finally(() => clearTimeout(timer));
}

async function resolveHubCloud(url, referer, nameHint) {
    const page = await getText(url, { Referer: referer || url }, 8000);
    if (!page) return [];
    let next = (page.match(/var\s+url\s*=\s*['"]([^'"]+)['"]/) || [])[1] ||
        (page.match(/href="(https?:\/\/[^"]*hubcloud\.php\?[^"]+)"/) || [])[1] || '';
    let html = page;
    if (next) {
        next = absUrl(next, url);
        html = await getText(next, { Referer: url }, 8000);
        if (!html) return [];
    }
    const fileName = stripTags((html.match(/<div[^>]*class="[^"]*card-header[^"]*"[^>]*>([\s\S]*?)<\/div>/i) || [])[1] || '') || nameHint ||
        stripTags((html.match(/<title>([^<]*)<\/title>/i) || [])[1] || '');
    const size = parseSize((html.match(/id="size"[^>]*>([^<]*)/i) || [])[1] || '') || parseSize(html.match(/Download File \[[^\]]+\]/i));
    const out = [];
    const pending = [];
    const re = /<a\s[^>]*href="(https?:\/\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
    const seen = {};
    let m;
    while ((m = re.exec(html)) !== null) {
        const href = decodeHtml(m[1]);
        const text = stripTags(m[2]).toLowerCase();
        if (seen[href] || /\/tg\/go|telegram|hbplay|\.zip(\?|$)/i.test(href + ' ' + text)) continue;
        seen[href] = true;
        if (/pixeldrain\./i.test(href)) {
            pending.push(resolvePixeldrain(href).then((r) => { if (r) out.push(Object.assign(r, { fileName: fileName || r.fileName, size: size || r.size })); }));
        } else if (/10gbps/.test(text) || /^https?:\/\/(pixel|gpdl\d*|fsl|10gbps)\.hubcloud\./i.test(href)) {
            pending.push(resolveTenGbps(href).then((u) => { if (u) out.push({ url: u, server: '10Gbps', fileName: fileName, size: size }); }));
        } else if (/(fsl|server|download)/.test(text) && isDirectHost(href)) {
            out.push({ url: href, server: /fslv2/.test(text) ? 'FSLv2' : /fsl/.test(text) ? 'FSL' : 'Direct', fileName: fileName, size: size });
        }
    }
    if (pending.length) await Promise.all(pending);
    return out;
}

async function resolveDriveHub(url) {
    const html = await getText(url, { Referer: SITE + '/' }, 8000);
    const hub = (html.match(/href="(https?:\/\/hubcloud\.[a-z]+\/(?:drive|video)\/[^"]+)"/i) || [])[1];
    const name = stripTags((html.match(/<title>([^<]*)<\/title>/i) || [])[1] || '').replace(/^DriveHub\s*\|\s*/i, '');
    return hub ? resolveHubCloud(hub, url, name) : [];
}

async function postStreams(postUrl, meta, isTv, season, episode) {
    const html = await getText(postUrl, { Referer: SITE + '/' });
    if (!html) return [];
    // Buttons: "Watch Online" (own HLS host or shortener), "Direct Link (Fast)" (timer-gated
    // file page or HubCloud), "G Drive Link" (DriveHub). "G Drive & Direct Link" and
    // "Single Download Links" are link packs behind the linkshub.fun shortener: not opened.
    const ids = [];
    const re = /data-linkid="([^"]+)"[^>]*>([^<]*)/g;
    let m;
    while ((m = re.exec(html)) !== null) {
        const text = decodeHtml(m[2]).toLowerCase();
        if (/single download|g ?drive\s*&\s*direct/.test(text)) continue;
        if (ids.indexOf(m[1]) < 0) ids.push(m[1]);
    }
    if (!ids.length) return [];
    // Resolve the buttons; keep only hosts we can read directly (never the shortener or the timer page).
    const dests = await mapLimit(ids.slice(0, 16), 8, (id) => resolveLinkId(id));
    const uniq = dests.filter((u, i) => u && dests.indexOf(u) === i);
    const streamPages = uniq.filter((u) => /dhubstream\.[a-z]+\/(file|embed)/i.test(u));
    const filePages = uniq.filter((u) => /hubcloud\.[a-z]+\/(drive|video)\/|drivehub\.[a-z]+\/file\//i.test(u));
    const [resolved, files] = await Promise.all([
        Promise.all(streamPages.map((u) => resolveDhubStream(u).catch(() => null))),
        Promise.all(filePages.map((u) => (/drivehub\./i.test(u) ? resolveDriveHub(u) : resolveHubCloud(u, SITE + '/')).catch(() => [])))
    ]);
    const cands = resolved.filter(Boolean);
    // For a series, keep only files that name the requested episode.
    const want = isTv ? new RegExp('s0*' + season + '\\s*e0*' + episode + '(?!\\d)|\\be0*' + episode + '(?!\\d)|episode\\s*0*' + episode + '(?!\\d)', 'i') : null;
    const out = [];
    const checks = await Promise.all(cands.map((c) => checkPlaylist(c.url, c.headers)));
    cands.forEach((c, i) => {
        if (checks[i] === 'dead') return;
        if (want && c.title && !want.test(c.title)) return;
        const quality = parseQuality(c.title + ' ' + c.url);
        const stream = {
            name: PROVIDER + ' | ' + (quality !== 'Unknown' ? quality : 'Auto') + ' | dhubstream',
            title: [c.title || meta.title, [quality !== 'Unknown' ? quality : '', 'HLS', checks[i] === 'ok' ? '✅ checked' : '⚠️ unverified'].filter(Boolean).join(' | ')].join('\n'),
            url: c.url,
            type: 'm3u8',
            quality: quality !== 'Unknown' ? quality : 'Auto',
            provider: PROVIDER,
            headers: c.headers,
            subtitles: c.subtitles && c.subtitles.length ? c.subtitles : undefined
        };
        if (/hindi|_hin|dual/i.test(c.title)) stream.language = 'hi';
        stream._rank = (checks[i] === 'ok' ? 100 : 0) + qualityRank(quality) * 10;
        out.push(stream);
    });
    // Files (HubCloud / DriveHub); the play check below opens each one before it is listed.
    const seenFile = {};
    [].concat.apply([], files).forEach((f) => {
        if (!f || !f.url || seenFile[f.url]) return;
        seenFile[f.url] = true;
        if (want && f.fileName && !want.test(f.fileName)) return;
        const quality = parseQuality(f.fileName + ' ' + f.url);
        const stream = {
            name: PROVIDER + ' | ' + (quality !== 'Unknown' ? quality : 'Auto') + ' | ' + f.server,
            title: [f.fileName || meta.title, [quality !== 'Unknown' ? quality : '', f.size, f.server].filter(Boolean).join(' | ')].join('\n'),
            url: f.url,
            quality: quality !== 'Unknown' ? quality : 'Auto',
            provider: PROVIDER,
            size: f.size || undefined,
            headers: { 'User-Agent': UA }
        };
        if (/hindi|\bhin\b|dual/i.test(f.fileName)) stream.language = 'hi';
        stream._rank = qualityRank(quality) * 10 + (f.server === '10Gbps' ? 0 : 5);
        out.push(stream);
    });
    out.sort((a, b) => b._rank - a._rank);
    out.forEach((s) => { delete s._rank; });
    return out;
}

async function searchSite(query) {
    const html = await getText(SITE + '/search/' + encodeURIComponent(query).replace(/%20/g, '+') + '/', { Referer: SITE + '/' });
    const out = [];
    const seen = {};
    const re = /<a[^>]+href="(https:\/\/d6\.downloadhub\.tw\/[a-z0-9][a-z0-9-]{7,}\/)"[^>]*>([\s\S]*?)<\/a>/gi;
    let m;
    while ((m = re.exec(html)) !== null) {
        const url = m[1];
        const text = stripTags(m[2]);
        if (text.length < 6 || /^(download|read more|home|contact|disclaimer)/i.test(text) || seen[url]) continue;
        if (/\/(category|tag|contact-us|disclaimer|privacy|bollywood-movies-list)\//.test(url)) continue;
        seen[url] = true;
        out.push({ url, title: text });
    }
    return out;
}

async function getStreams(tmdbId, mediaType, season, episode) {
    const isTv = mediaType === 'tv' || mediaType === 'series';
    if (!isTv && mediaType !== 'movie') return [];
    try {
        const meta = await getTmdb(tmdbId, isTv ? 'tv' : 'movie');
        if (!meta) return [];
        let results = await searchSite(meta.title);
        if (!results.length && meta.originalTitle && meta.originalTitle !== meta.title) results = await searchSite(meta.originalTitle);
        let matches = results.filter((r) => titleMatches(meta.title, r.title) || (meta.originalTitle && titleMatches(meta.originalTitle, r.title)));
        if (isTv) {
            matches = matches.filter((r) => /season|episode|s\d|all episodes|web series/i.test(r.title));
            // Season packs: keep the requested season's posts when the titles/URLs name seasons.
            const seasonRe = new RegExp('\\bs0*' + season + '(?!\\d)|season[\\s-]*0*' + season + '(?!\\d)', 'i');
            const named = (r) => /\bs\d{1,2}(?!\d)|season[\s-]*\d/i.test(r.title + ' ' + r.url);
            const inSeason = matches.filter((r) => seasonRe.test(r.title + ' ' + r.url));
            matches = inSeason.length ? inSeason : matches.filter((r) => !named(r));
        } else if (meta.year) {
            matches = matches.filter((r) => { const y = (r.title.match(/(19|20)\d{2}/) || [])[0]; return !y || Math.abs(Number(y) - meta.year) <= 1; });
        }
        if (!matches.length) { log('no match for ' + meta.title); return []; }
        // Sponsored "voice over" re-uploads link to file lockers we can't read, cams are poor: try the rest first.
        const weak = (r) => (/voice over|4rabet|1xbet/i.test(r.title) ? 2 : 0) + (/\b(cam|camrip|hdcam|hdts|pdvd|hdtc)\b/i.test(r.title) ? 1 : 0);
        matches = matches.map((r, i) => ({ r, i })).sort((a, b) => (weak(a.r) - weak(b.r)) || (a.i - b.i)).map((o) => o.r);
        const chosen = matches.slice(0, 3);
        log('posts: ' + chosen.map((p) => p.title).join(' / '));
        const lists = await Promise.all(chosen.map((p) => postStreams(p.url, meta, isTv, season, episode)));
        const all = [].concat.apply([], lists);
        const seen = {};
        return all.filter((s) => !seen[s.url] && (seen[s.url] = true));
    } catch (e) {
        log('error ' + e.message);
        return [];
    }
}

module.exports = { getStreams };

// --- Morrow: quality labels (shared snippet, keep identical across providers) ---
// Every stream gets a real quality: HLS streams without one are read from the master playlist's
// highest RESOLUTION (width counts too: 1920x800 is 1080p), files from their name. A server that
// (same name and language) keeps its 480p/360p copies after its better ones; the list is sorted best quality first.
// At most 3 master playlists are read per request, and none when the provider answered within 2.5 s
// (a fast first answer matters more than a label; those streams stay "Auto").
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
      if (isHls(st) && probes < 3 && spent > 2500) {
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
      // Lower-quality copies are kept (listed after the better ones): they are fallbacks that play.
      var kept = list.slice();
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
