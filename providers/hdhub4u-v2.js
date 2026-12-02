// HDHub4u (new17.hdhub4u.cl; hdhub4u.hot is only a link page) — HubCloud / HubCDN links for Bollywood, Hindi-dubbed movies and web series.
// Built 2026-12 for Morrow (QuickJS provider runtime).
const PROVIDER = 'HDHub4u';

// ---------------------------------------------------------------------------
// Shared helpers (same block in every Morrow desi provider of 2026-12):
// HTTP with timeouts, TMDB lookup, link checking and the file-host resolvers
// HubCloud / HubDrive / HubCDN / GDFlix / DriveSeed / pixeldrain / 10Gbps.
// ---------------------------------------------------------------------------
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const TMDB_KEY_FALLBACK = '439c478a771f35c05022f9feabcca01c';
const REQUEST_TIMEOUT_MS = 10000;
const CHECK_TIMEOUT_MS = 6000;
// GDFlix/DriveSeed generate the instant file on demand; the redirect can take 10-15 s.
const INSTANT_TIMEOUT_MS = 18000;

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

async function postForm(url, fields, headers, timeoutMs) {
    const body = Object.keys(fields).map((k) => encodeURIComponent(k) + '=' + encodeURIComponent(fields[k])).join('&');
    try {
        const res = await httpFetch(url, {
            method: 'POST',
            body: body,
            headers: Object.assign({ 'Content-Type': 'application/x-www-form-urlencoded' }, headers || {})
        }, timeoutMs);
        if (!res || !res.ok) return '';
        return await res.text();
    } catch (e) { return ''; }
}

// One redirect hop without following it: returns the absolute Location or ''.
async function redirectTarget(url, headers, timeoutMs) {
    try {
        const res = await httpFetch(url, { redirect: 'manual', headers: headers || {} }, timeoutMs || CHECK_TIMEOUT_MS);
        const loc = res && res.headers && res.headers.get && res.headers.get('location');
        return loc ? new URL(loc, url).toString() : '';
    } catch (e) { return ''; }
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

function slugify(s) { return normTitle(s).replace(/\s+/g, '-'); }

// True when every word of the wanted title appears at the start of the candidate title.
function titleMatches(wanted, candidate) {
    const w = normTitle(wanted).replace(/^the /, '');
    const c = normTitle(candidate).replace(/^(download|watch) /, '').replace(/^the /, '');
    if (!w || !c) return false;
    if (c === w) return true;
    if (c.indexOf(w + ' ') !== 0) return false;
    // "Fight Club" must not match "Fight Club Returns" etc.: what follows must be year/season/meta.
    const rest = c.slice(w.length + 1);
    return /^(19|20)\d{2}\b|^(season|s\d|series|hindi|dual|multi|full|web|movie|tv|complete|all|part|\d{3,4}p)/.test(rest);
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

function parseSize(s) {
    const m = String(s || '').match(/(\d+(?:\.\d+)?)\s*(GB|MB)/i);
    return m ? m[1] + ' ' + m[2].toUpperCase() : '';
}

function sizeMb(size) {
    const m = String(size || '').match(/([\d.]+)\s*(GB|MB)/i);
    if (!m) return 0;
    return parseFloat(m[1]) * (/GB/i.test(m[2]) ? 1024 : 1);
}

function qualityRank(q) { return { '2160p': 5, '1080p': 4, '720p': 3, '480p': 2, '360p': 1 }[q] || 0; }

function pad2(n) { return String(n).padStart(2, '0'); }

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
        year: date ? Number(String(date).slice(0, 4)) : 0,
        poster: data.poster_path || '',
        backdrop: data.backdrop_path || '',
        imdbId: (data.external_ids && data.external_ids.imdb_id) || data.imdb_id || ''
    };
}

// "ok": answered with a non-HTML body; "dead": definite refusal / HTML error page;
// "unknown": the check itself timed out (the link may still play).
// When `info` is given, the file name from Content-Disposition is stored in info.fileName.
async function checkLink(url, headers, info) {
    const looksLikeVideo = (res) => {
        if (!res || !(res.status === 200 || res.status === 206)) return false;
        const ct = String((res.headers && res.headers.get && res.headers.get('content-type')) || '').toLowerCase();
        if (/text\/|json|html/.test(ct)) return false;
        if (info) {
            const cd = String((res.headers.get && res.headers.get('content-disposition')) || '');
            const fn = cd.match(/filename\*?=(?:UTF-8'')?"?([^";]+)"?/i);
            if (fn) { try { info.fileName = decodeURIComponent(fn[1]); } catch (e) { info.fileName = fn[1]; } }
        }
        return true;
    };
    // Drive-backed workers.dev mirrors answer HEAD (and tiny ranges) with success even when
    // the file's Drive download quota is exhausted; a 1 MiB range is refused in that case.
    const headFirst = !/\.workers\.dev\//i.test(url);
    const probeRange = headFirst ? 'bytes=0-1' : 'bytes=0-1048575';
    if (headFirst) try {
        const head = await httpFetch(url, { method: 'HEAD', headers: headers || {} }, CHECK_TIMEOUT_MS);
        if (looksLikeVideo(head)) return 'ok';
        if (!head || !head.status) return 'unknown';
        if (head.status === 403 || head.status === 404 || head.status === 410 || head.status >= 500) return 'dead';
    } catch (e) { return 'unknown'; }
    try {
        const get = await httpFetch(url, { headers: Object.assign({}, headers || {}, { Range: probeRange }) }, CHECK_TIMEOUT_MS);
        if (!get || !get.status) return 'unknown';
        return looksLikeVideo(get) ? 'ok' : 'dead';
    } catch (e) { return 'unknown'; }
}

// HLS playlists are checked by fetching the playlist itself.
async function checkPlaylist(url, headers) {
    try {
        const res = await httpFetch(url, { headers: headers || {} }, CHECK_TIMEOUT_MS);
        if (!res || !res.status) return 'unknown';
        if (!res.ok) return 'dead';
        const body = await res.text();
        return /#EXTM3U/.test(body) ? 'ok' : 'dead';
    } catch (e) { return 'unknown'; }
}

function isDirectHost(url) {
    return /(\.r2\.cloudflarestorage\.com|\.r2\.dev|\.workers\.dev|googleusercontent\.com|pixeldrain\.[a-z]+\/api\/file)/i.test(url);
}

// --- pixeldrain: keep only files that still exist --------------------------------
async function resolvePixeldrain(href) {
    const m = String(href).match(/pixeldrain\.[a-z]+\/(?:u|api\/file)\/([A-Za-z0-9]+)/i);
    if (!m) return null;
    const info = await getJson('https://pixeldrain.dev/api/file/' + m[1] + '/info', {}, CHECK_TIMEOUT_MS);
    if (!info || !info.id) return null;
    return { url: 'https://pixeldrain.dev/api/file/' + m[1] + '?download', server: 'Pixeldrain', fileName: info.name || '', size: info.size ? (info.size / 1073741824).toFixed(2) + ' GB' : '' };
}

// --- HubCloud "10Gbps" button: walk the redirects to the ?link= googleusercontent file --
async function resolveTenGbps(url) {
    let current = url;
    for (let hop = 0; hop < 5; hop++) {
        const next = await redirectTarget(current, { Referer: 'https://hubcloud.mov/' });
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
}

// --- HubCloud (drive/video page -> gamerxyt/hubcloud.php -> server buttons) -------
async function resolveHubCloud(url, referer) {
    const page = await getText(url, { Referer: referer || url });
    if (!page) return [];
    let next = (page.match(/var\s+url\s*=\s*['"]([^'"]+)['"]/) || [])[1] ||
        (page.match(/href="(https?:\/\/[^"]*hubcloud\.php\?[^"]+)"/) || [])[1] ||
        (page.match(/<a[^>]+id="download"[^>]+href="([^"]+)"/) || [])[1] || '';
    let html = page;
    if (next) {
        next = absUrl(next, url);
        html = await getText(next, { Referer: url }, 12000);
        if (!html) return [];
    }
    const fileName = stripTags((html.match(/<div[^>]*class="[^"]*card-header[^"]*"[^>]*>([\s\S]*?)<\/div>/i) || [])[1] || '') ||
        stripTags((html.match(/<title>([^<]*)<\/title>/i) || [])[1] || '');
    const size = parseSize((html.match(/id="size"[^>]*>([^<]*)/i) || [])[1] || '');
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
        } else if (/fsl/.test(text) && /^https?:\/\//.test(href) && !/hubcloud\.[a-z]+\/(drive|video)/i.test(href)) {
            out.push({ url: href, server: 'FSL', fileName: fileName, size: size });
        }
    }
    if (pending.length) await Promise.all(pending);
    return out;
}

// --- HubDrive file page -> its HubCloud link ----------------------------------
async function resolveHubDrive(url, referer) {
    const html = await getText(url, { Referer: referer || url });
    const hub = (html.match(/href="(https?:\/\/hubcloud\.[a-z]+\/(?:drive|video)\/[^"]+)"/i) || [])[1];
    return hub ? resolveHubCloud(hub, url) : [];
}

// --- HubCDN "Instant": base64 redirect to .../dl/?link=<googleusercontent> --------
async function resolveHubCdn(url) {
    const html = await getText(url, {});
    const reurl = (html.match(/reurl\s*=\s*"([^"]+)"/) || [])[1] || '';
    let target = reurl;
    const r = reurl.match(/[?&]r=([^&]+)/);
    if (r) target = b64decode(decodeURIComponent(r[1]));
    const link = (target.match(/[?&]link=(https?:\/\/[^&]+)/) || [])[1];
    if (!link) return [];
    let direct = link;
    try { direct = decodeURIComponent(link); } catch (e) {}
    return [{ url: direct, server: 'HubCDN', fileName: '', size: '' }];
}

// --- GDFlix / DriveSeed (same file-page software): "Instant DL" -> ?url=<google file> --
async function resolveFilePage(url, label, referer) {
    let pageUrl = url;
    let html = '';
    for (let i = 0; i < 3 && !html; i++) {
        const res = await httpFetch(pageUrl, { headers: { Referer: referer || pageUrl } }).catch(() => null);
        if (!res || !res.ok) return [];
        const finalUrl = res.url || pageUrl;
        const body = await res.text();
        // DriveSeed "r?key=" pages are a one-line JS redirect to /file/<id>.
        const jsRedirect = body.length < 3000 && (body.match(/location\.replace\("([^"]+)"\)/) || [])[1];
        if (jsRedirect) {
            if (jsRedirect === '/404') return [];
            pageUrl = absUrl(jsRedirect, finalUrl);
            continue;
        }
        pageUrl = finalUrl;
        html = body;
    }
    if (!html) return [];
    const fileName = stripTags((html.match(/Name\s*:\s*([^<]+)</i) || [])[1] || '');
    const size = parseSize((html.match(/Size\s*:\s*([^<|]+)/i) || [])[1] || '');
    const out = [];
    const pending = [];
    const re = /<a\s[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
    let m;
    while ((m = re.exec(html)) !== null) {
        const href = absUrl(m[1], pageUrl);
        const text = stripTags(m[2]).toLowerCase();
        if (/instant\s*(dl|download)/.test(text)) {
            pending.push(redirectTarget(href, { Referer: pageUrl }, INSTANT_TIMEOUT_MS).then((loc) => {
                const q = loc.match(/[?&]url=([^&]+)/);
                let direct = q ? q[1] : (/googleusercontent\.com/.test(loc) ? loc : '');
                try { direct = decodeURIComponent(direct); } catch (e) {}
                // These generated Google links stop answering ~1-2 min after they are made.
                if (/^https?:\/\//.test(direct)) out.push({ url: direct, server: label + ' Instant', fileName: fileName, size: size, shortLived: true });
            }));
        } else if (/pixeldrain\./i.test(href)) {
            pending.push(resolvePixeldrain(href).then((r) => { if (r) out.push(Object.assign(r, { fileName: fileName || r.fileName, size: size || r.size })); }));
        }
    }
    if (pending.length) await Promise.all(pending);
    return out;
}

// Dispatch any supported host link to its resolver.
async function resolveHost(url, referer) {
    try {
        if (/hubcloud\.[a-z]+\/(drive|video)\//i.test(url)) return await resolveHubCloud(url, referer);
        if (/hubdrive\.[a-z]+\/file\//i.test(url)) return await resolveHubDrive(url, referer);
        if (/hubcdn\.[a-z]+\/file\//i.test(url)) return await resolveHubCdn(url);
        if (/gdflix\.|fastdlserver\./i.test(url)) return await resolveFilePage(url, 'GDFlix', referer);
        if (/driveseed\.|driveleech\./i.test(url)) return await resolveFilePage(url, 'DriveSeed', referer);
        if (/pixeldrain\./i.test(url)) { const r = await resolvePixeldrain(url); return r ? [r] : []; }
    } catch (e) { log('resolve failed ' + url + ': ' + e.message); }
    return [];
}

// Checks every candidate, drops dead ones and builds the Morrow stream objects.
// cand: {url, server, fileName, size, quality, label, headers, subtitles, type}
async function finalizeStreams(cands, meta) {
    const seen = {};
    const list = cands.filter((c) => c && c.url && !seen[c.url] && (seen[c.url] = true));
    const infos = list.map(() => ({}));
    const checks = await Promise.all(list.map((c, i) => c.state ? c.state : /\.m3u8|\/hls/i.test(c.url) ? checkPlaylist(c.url, c.headers) : checkLink(c.url, c.headers, infos[i])));
    list.forEach((c, i) => { if (!c.fileName && infos[i].fileName) c.fileName = infos[i].fileName; });
    const out = [];
    list.forEach((c, i) => {
        if (checks[i] === 'dead') return;
        const text = (c.fileName || '') + ' ' + (c.label || '') + ' ' + (c.langHint || '');
        const quality = c.quality && c.quality !== 'Unknown' ? c.quality : parseQuality((c.fileName || '') + ' ' + (c.label || ''));
        const size = c.size || parseSize(c.label || '');
        const hindi = /hindi|\bhin\b/i.test(text);
        const lines = [
            (c.fileName || (meta.title + (meta.year ? ' (' + meta.year + ')' : '') + ' ' + (c.label || ''))).trim(),
            [quality !== 'Unknown' ? quality : '', size ? '💾 ' + size : '', c.server || '', checks[i] === 'ok' ? '✅ checked' : '⚠️ unverified', c.shortLived ? '⏱ play soon (link expires in ~1 min)' : ''].filter(Boolean).join(' | ')
        ];
        const stream = {
            name: PROVIDER + ' | ' + (quality !== 'Unknown' ? quality : 'Auto') + (c.server ? ' | ' + c.server : ''),
            title: lines.join('\n'),
            url: c.url,
            quality: quality !== 'Unknown' ? quality : 'Auto',
            size: size || undefined,
            headers: c.headers || undefined
        };
        if (c.type) stream.type = c.type;
        if (c.subtitles && c.subtitles.length) stream.subtitles = c.subtitles;
        if (hindi) stream.language = 'hi';
        stream._rank = (checks[i] === 'ok' ? 100 : 0) + (c.shortLived ? 0 : 50) + qualityRank(quality) * 10 + Math.min(9, sizeMb(size) / 2048);
        out.push(stream);
    });
    out.sort((a, b) => b._rank - a._rank);
    out.forEach((s) => { delete s._rank; });
    log('links: ' + out.length + ' live of ' + list.length);
    return out;
}

// --- Embed players (JWPlayer pages: vidmoly, lulustream/lplaygo, ...) -----------------
// Dean Edwards p,a,c,k,e,d unpacker (pure string substitution, nothing is evaluated).
function unpackPacked(html) {
    const m = String(html).match(/}\('([\s\S]*?)',\s*(\d+),\s*(\d+),\s*'([\s\S]*?)'\.split\('\|'\)/);
    if (!m) return '';
    const payload = m[1].replace(/\'/g, "'");
    const radix = Number(m[2]);
    const words = m[4].split('|');
    return payload.replace(/\b\w+\b/g, (w) => {
        const i = parseInt(w, radix);
        return !isNaN(i) && i < words.length && words[i] ? words[i] : w;
    });
}

// Reads the "sources"/"tracks" of a JWPlayer setup from an embed page.
async function extractJwEmbed(embedUrl, referer) {
    let origin = '';
    try { origin = new URL(embedUrl).origin; } catch (e) { return null; }
    const res = await httpFetch(embedUrl, { headers: { Referer: referer } }).catch(() => null);
    if (!res || !res.ok) return null;
    const finalUrl = res.url || embedUrl;
    try { origin = new URL(finalUrl).origin; } catch (e) {}
    let html = await res.text();
    if (/eval\(function\(p,a,c,k,e,d\)/.test(html)) html += '\n' + unpackPacked(html);
    let title = stripTags((html.match(/<title>([^<]*)<\/title>/i) || [])[1] || '');
    if (!title || /^(embed|player|watch)$/i.test(title)) title = stripTags((html.match(/name="description"\s+content="([^"]*)"/i) || [])[1] || '');
    const files = [];
    // StreamWish-style players keep their HLS URLs in a "links" object (hls2 = absolute CDN URL).
    const links = html.match(/var\s+links\s*=\s*(\{[^}]*\})/);
    if (links) {
        try {
            const obj = JSON.parse(links[1]);
            ['hls4', 'hls2', 'hls3'].forEach((k) => { if (obj[k] && /\.m3u8/.test(obj[k])) files.push(obj[k]); });
        } catch (e) {}
    }
    const re = /(?:file|src)\s*:\s*["']([^"']+\.(?:m3u8|mp4)[^"']*)["']/g;
    let m;
    while ((m = re.exec(html)) !== null) if (files.indexOf(m[1]) < 0) files.push(m[1]);
    const subtitles = [];
    const tr = /\{\s*file\s*:\s*["']([^"']+\.(?:vtt|srt)[^"']*)["']\s*,\s*label\s*:\s*["']([^"']+)["']\s*,\s*kind\s*:\s*["']captions["']/g;
    while ((m = tr.exec(html)) !== null) {
        if (/empty\.srt/.test(m[1])) continue;
        const lang = m[2];
        subtitles.push({ url: absUrl(m[1], finalUrl), language: lang.slice(0, 2).toLowerCase(), name: lang });
    }
    if (!files.length) return null;
    const headers = { Referer: origin + '/', Origin: origin, 'User-Agent': UA };
    // Several mirrors of one file: keep the first that answers with a playlist.
    const urls = files.slice(0, 3).map((f) => absUrl(f, finalUrl));
    const states = await Promise.all(urls.map((u) => /\.m3u8/.test(u) ? checkPlaylist(u, headers) : checkLink(u, headers)));
    let pick = states.indexOf('ok');
    if (pick < 0) pick = states.indexOf('unknown');
    if (pick < 0) return null;
    return { title: title, url: urls[pick], headers: headers, subtitles: subtitles, state: states[pick] };
}

// ---------------------------------------------------------------------------
// HDHub4u: the site search is a Typesense proxy (search.pingora.fyi) that also
// indexes the IMDb id, so posts are found by IMDb id first and by title second.
// Movies: HubCloud "drive" buttons per quality. Series: one post per season with
// "EPiSODE N" blocks; each quality line has HubDrive (-> HubCloud) and HubCDN
// "Instant" (-> googleusercontent) links.
// ---------------------------------------------------------------------------
const SITE_URLS = ['https://new17.hdhub4u.cl'];
const SEARCH_URL = 'https://search.pingora.fyi/collections/post/documents/search';
const MAX_MOVIE_LINKS = 7;

async function searchPosts(base, query) {
    const url = SEARCH_URL + '?q=' + encodeURIComponent(query) +
        '&query_by=post_title,category,stars,director,imdb_id&query_by_weights=4,2,2,2,4' +
        '&sort_by=sort_by_date:desc&limit=15&highlight_fields=none&use_cache=true&page=1';
    const data = await getJson(url, { Referer: base + '/', Origin: base });
    return ((data && data.hits) || []).map((h) => h.document).filter(Boolean);
}

function seasonOf(title) {
    const m = String(title).match(/season\s*0*(\d+)|\bS0*(\d+)\b/i);
    return m ? Number(m[1] || m[2]) : 0;
}

function pickPost(docs, meta, isTv, season) {
    let best = null;
    for (const d of docs) {
        const title = decodeHtml(d.post_title || '');
        const byImdb = meta.imdbId && d.imdb_id === meta.imdbId;
        if (!byImdb && !titleMatches(meta.title, title) && !(meta.originalTitle && titleMatches(meta.originalTitle, title))) continue;
        const isSeries = /season|episode|series/i.test(title);
        if (isTv !== isSeries) continue;
        let score = byImdb ? 3 : 1;
        if (isTv) {
            if (seasonOf(title) !== Number(season)) continue;
        } else if (meta.year) {
            const y = Number((title.match(/\((19|20)\d{2}\)/) || ['', 0])[0].slice(1, 5));
            if (y && Math.abs(y - meta.year) > 1) continue;
            if (y === meta.year) score += 1;
        }
        if (!best || score > best.score) best = { url: d.permalink, title: title, score: score };
    }
    return best;
}

function movieEntries(html, pageUrl) {
    const out = [];
    const re = /<a\s[^>]*href="(https?:\/\/(?:hubcloud|hubdrive|hubcdn)\.[a-z]+\/(?:drive|video|file)\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
    let m;
    while ((m = re.exec(html)) !== null) {
        const label = stripTags(m[2]);
        if (/\d{3,4}p|4k/i.test(label)) out.push({ label: label, url: decodeHtml(m[1]) });
    }
    // Prefer one link per quality/size: the page lists x264 and HEVC variants.
    return out.slice(0, MAX_MOVIE_LINKS);
}

// Older series posts wrap each episode link in a "?id=" redirect page (greenmotors,
// gadgetsweb, ...) whose s('o','...') value is base64(rot13(base64(base64(json)))).
function rot13(s) {
    return String(s || '').replace(/[a-zA-Z]/g, (c) => {
        const code = c.charCodeAt(0) + 13;
        return String.fromCharCode(code <= (c <= 'Z' ? 90 : 122) ? code : code - 26);
    });
}

async function decodeRedirect(url) {
    const html = await getText(url, {});
    const v = (html.match(/s\(\s*'o'\s*,\s*'([^']+)'/) || html.match(/['"]o['"]\s*,\s*['"]([^'"]+)['"]/) || [])[1];
    if (!v) return '';
    try {
        const data = JSON.parse(b64decode(rot13(b64decode(b64decode(v)))));
        return data && data.o ? b64decode(data.o).trim() : '';
    } catch (e) { return ''; }
}

// Variant: one <h4> per episode, "<a href=redirect>E02</a> | <a>Watch</a>".
function shortEpisodeEntries(html, episode) {
    const out = [];
    const re = /<a\s[^>]*href="([^"]+)"[^>]*>\s*(?:<[^>]+>)*\s*(?:E|EP|Episode)\s*0*(\d+)\s*(?:<[^>]+>)*\s*<\/a>/gi;
    let m;
    while ((m = re.exec(html)) !== null) {
        if (Number(m[2]) === Number(episode)) out.push({ label: 'E' + pad2(episode), quality: 'Unknown', url: decodeHtml(m[1]), redirect: !/hub(cloud|drive|cdn)\./i.test(m[1]) });
    }
    return out.slice(0, 4);
}

function episodeEntries(html, episode) {
    const parts = html.split(/(?=EPiSODE\s*\d+)/i);
    const out = [];
    for (const part of parts) {
        const em = part.match(/^EPiSODE\s*0*(\d+)/i);
        if (!em || Number(em[1]) !== Number(episode)) continue;
        const re = /<h4[^>]*>([\s\S]*?)<\/h4>/gi;
        let m;
        while ((m = re.exec(part)) !== null) {
            const quality = parseQuality(stripTags(m[1]));
            if (quality === 'Unknown') continue;
            const links = m[1].match(/href="https?:\/\/(?:hubdrive|hubcdn|hubcloud)\.[a-z]+\/[^"]+"/gi) || [];
            links.forEach((h) => out.push({ label: quality + ' E' + pad2(episode), quality: quality, url: decodeHtml(h.slice(6, -1)) }));
        }
        break;
    }
    return out;
}

async function getStreams(tmdbId, mediaType, season, episode) {
    const isTv = mediaType === 'tv' || mediaType === 'series';
    if (!isTv && mediaType !== 'movie') return [];
    try {
        const meta = await getTmdb(tmdbId, isTv ? 'tv' : 'movie');
        if (!meta) return [];
        let post = null;
        let base = SITE_URLS[0];
        for (const b of SITE_URLS) {
            const queries = [];
            if (meta.imdbId) queries.push(meta.imdbId);
            queries.push(isTv ? meta.title + ' season ' + season : meta.title);
            const results = await Promise.all(queries.map((q) => searchPosts(b, q)));
            post = pickPost([].concat.apply([], results), meta, isTv, season);
            if (post) { base = b; break; }
        }
        if (!post) { log('no match for ' + meta.title); return []; }
        const pageUrl = absUrl(post.url, base);
        log('post ' + pageUrl);
        const html = await getText(pageUrl, { Referer: base + '/' });
        let entries = isTv ? episodeEntries(html, episode) : movieEntries(html, pageUrl);
        if (isTv && !entries.length) {
            entries = shortEpisodeEntries(html, episode);
            const targets = await Promise.all(entries.map((e) => e.redirect ? decodeRedirect(e.url) : e.url));
            entries = entries.map((e, i) => Object.assign(e, { url: targets[i] })).filter((e) => /^https?:/.test(e.url));
            // The redirect may land on an hblinks "archives" page listing the episode's mirrors.
            const expanded = await Promise.all(entries.map(async (e) => {
                if (/hub(cloud|drive|cdn)\./i.test(e.url)) return [e];
                const page = await getText(e.url, { Referer: pageUrl });
                const hubs = page.match(/href="https?:\/\/(?:hubcloud|hubdrive|hubcdn)\.[a-z]+\/(?:drive|video|file)\/[^"]+"/gi) || [];
                const seen = {};
                return hubs.map((h) => decodeHtml(h.slice(6, -1))).filter((u) => !seen[u] && (seen[u] = true))
                    .filter((u) => !/hubdrive\./i.test(u)) // HubDrive only repeats the HubCloud file
                    .slice(0, 6).map((u) => ({ label: e.label, quality: 'Unknown', url: u }));
            }));
            entries = [].concat.apply([], expanded);
        }
        log('entries ' + entries.length);
        const resolved = await Promise.all(entries.map((e) => resolveHost(e.url, pageUrl).then((list) =>
            list.map((r) => Object.assign(r, { label: e.label, langHint: post.title, quality: parseQuality(r.fileName + ' ' + e.label) })))));
        let cands = [].concat.apply([], resolved);
        if (isTv) {
            const want = new RegExp('S0*' + season + '\\s*E0*' + episode + '(?!\\d)|E(?:P|pisode)?\\s*0*' + episode + '(?!\\d)', 'i');
            cands = cands.filter((c) => !c.fileName || want.test(c.fileName));
        }
        return finalizeStreams(cands, meta);
    } catch (e) {
        log('error ' + e.message);
        return [];
    }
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
