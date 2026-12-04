// TamilGun (tamilgun.now) — Tamil movies. 2026-12.
// Search page cards -> post -> PlayHQ player (play.playallu.xyz, AES "Salted__" request/response
// decrypted with crypto-js) and the spirituallifewell server list (direct HLS + mirrors).
// The post's description/publish year must fit the TMDB release year; dead servers are dropped.
'use strict';

// ---------------------------------------------------------------------------
// Hoster extractors (2026-12). Each takes an embed page URL and returns playable
// media: [{ url, type: 'm3u8'|'mp4', quality, headers, subtitles, host, label }].
// Dead files and expired links come back as [] and are dropped by the caller.
// ---------------------------------------------------------------------------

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

var BROWSER_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

function withTimeout(promise, ms) {
  return new Promise(function (resolve, reject) {
    var timer = setTimeout(function () { reject(new Error('timeout')); }, ms);
    promise.then(function (v) { clearTimeout(timer); resolve(v); }, function (e) { clearTimeout(timer); reject(e); });
  });
}

// fetch with a hard timeout and a browser User-Agent unless one is given.
function httpGet(url, options, ms) {
  var opts = Object.assign({}, options || {});
  opts.headers = Object.assign({ 'User-Agent': BROWSER_UA }, opts.headers || {});
  var limit = ms || 10000;
  opts.timeoutMs = limit;
  return withTimeout(fetch(url, opts), limit);
}

function httpText(url, headers, ms) {
  return httpGet(url, { headers: headers || {} }, ms).then(function (res) {
    if (!res.ok) throw new Error('HTTP ' + res.status + ' ' + url);
    return res.text().then(function (text) { return { text: text, url: res.url || url }; });
  });
}

function decodeEntities(s) {
  return String(s || '')
    .replace(/&#(\d+);/g, function (m, n) { return String.fromCharCode(parseInt(n, 10)); })
    .replace(/&#x([0-9a-f]+);/gi, function (m, n) { return String.fromCharCode(parseInt(n, 16)); })
    .replace(/&quot;/g, '"').replace(/&#039;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
}

function absoluteUrl(url, base) {
  if (!url) return '';
  url = decodeEntities(String(url).trim());
  if (url.indexOf('//') === 0) return 'https:' + url;
  try { return new URL(url, base).href; } catch (_) { return url; }
}

function originOf(url) {
  try { return new URL(url).origin; } catch (_) { return ''; }
}

function hostOf(url) {
  try { return new URL(url).hostname.replace(/^www\./, '').toLowerCase(); } catch (_) { return ''; }
}

// Every <iframe src> / data-src / data-video URL in a page, deduplicated.
function collectEmbedUrls(html, base) {
  var out = [];
  var re = /<iframe\b[^>]*?\s(?:data-src|src)\s*=\s*["']([^"']+)["']/gi;
  var m;
  while ((m = re.exec(html))) out.push(absoluteUrl(m[1], base));
  var re2 = /data-(?:video|embed|src|url)\s*=\s*["'](https?:\/\/[^"']+|\/\/[^"']+)["']/gi;
  while ((m = re2.exec(html))) out.push(absoluteUrl(m[1], base));
  return out.filter(function (u, i) { return /^https?:\/\//.test(u) && out.indexOf(u) === i; });
}

// Dean Edwards packer: eval(function(p,a,c,k,e,d){...}('payload',radix,count,'w|o|r|d|s'.split('|'),0,{}))
function unpackPacked(source) {
  var m = /\}\s*\(\s*'((?:[^'\\]|\\.)*)'\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*'((?:[^'\\]|\\.)*)'\.split\('\|'\)/.exec(source);
  if (!m) return '';
  var payload = m[1].replace(/\\'/g, "'").replace(/\\\\/g, '\\');
  var radix = parseInt(m[2], 10);
  var count = parseInt(m[3], 10);
  var words = m[4].split('|');
  function toBase(n) {
    var head = n < radix ? '' : toBase(Math.floor(n / radix));
    var d = n % radix;
    return head + (d > 35 ? String.fromCharCode(d + 29) : d.toString(36));
  }
  var dict = {};
  while (count--) { var key = toBase(count); dict[key] = words[count] || key; }
  return payload.replace(/\b\w+\b/g, function (w) { return Object.prototype.hasOwnProperty.call(dict, w) ? dict[w] : w; });
}

// Page HTML plus every unpacked eval(p,a,c,k,e,d) block in it.
function expandPacked(html) {
  var parts = [html];
  var idx = -1;
  while ((idx = html.indexOf('eval(function(p,a,c,k,e,', idx + 1)) >= 0) {
    var code = unpackPacked(html.slice(idx, idx + 400000));
    if (code) parts.push(code);
  }
  return parts.join('\n');
}

function qualityFromText(text) {
  var m = /\b(2160|1440|1080|720|576|480|360|240)p\b/i.exec(String(text || ''));
  if (m) return m[1] + 'p';
  if (/\b4k\b|uhd/i.test(text || '')) return '2160p';
  return '';
}

function languageCode(label) {
  var s = String(label || '').toLowerCase();
  var map = { english: 'en', eng: 'en', en: 'en', hindi: 'hi', hin: 'hi', tamil: 'ta', tam: 'ta', telugu: 'te', malayalam: 'ml', kannada: 'kn',
    korean: 'ko', japanese: 'ja', chinese: 'zh', spanish: 'es', arabic: 'ar', indonesian: 'id', malay: 'ms', thai: 'th', vietnamese: 'vi', french: 'fr', portuguese: 'pt' };
  if (map[s]) return map[s];
  for (var k in map) if (s.indexOf(k) === 0) return map[k];
  return s.length === 2 ? s : 'und';
}

// JWPlayer-style tracks:[{file:"..",label:"English",kind:"captions"}] -> Morrow subtitles.
function jwSubtitles(code, base, headers) {
  var subs = [];
  var re = /\{\s*file\s*:\s*["']([^"']+\.(?:vtt|srt)[^"']*)["']\s*,\s*label\s*:\s*["']([^"']*)["']\s*,\s*kind\s*:\s*["'](?:captions|subtitles)["']/gi;
  var m;
  while ((m = re.exec(code))) {
    var url = absoluteUrl(m[1], base);
    if (subs.some(function (s) { return s.url === url; })) continue;
    subs.push({ url: url, language: languageCode(m[2]), name: m[2] || 'Subtitle', headers: headers });
  }
  return subs;
}

// Is the media URL alive? HLS must answer with a playlist, files with non-HTML bytes.
function probeMedia(stream) {
  var headers = Object.assign({}, stream.headers || {});
  if (stream.type === 'm3u8') {
    return httpGet(stream.url, { headers: headers }, 6000).then(function (res) {
      if (!res.ok) return false;
      return res.text().then(function (t) { return /^\s*#EXTM3U/.test(t.replace(/^\ufeff/, '')); });
    }).catch(function () { return false; });
  }
  headers.Range = 'bytes=0-1';
  return httpGet(stream.url, { headers: headers }, 6000).then(function (res) {
    var type = String(res.headers.get('content-type') || '').toLowerCase();
    return (res.status === 200 || res.status === 206) && type.indexOf('text/html') < 0 && type.indexOf('json') < 0;
  }).catch(function () { return false; });
}

// --- VOE (voe.sx, embedshare.xyz/e/, and its rotating mirror domains) ---
function voeDecode(encoded) {
  var t = encoded.replace(/[a-zA-Z]/g, function (c) {
    var base = c <= 'Z' ? 65 : 97;
    return String.fromCharCode((c.charCodeAt(0) - base + 13) % 26 + base);
  });
  ['@$', '^^', '~@', '%?', '*~', '!!', '#&'].forEach(function (junk) { t = t.split(junk).join(''); });
  t = atob(t);
  var shifted = '';
  for (var i = 0; i < t.length; i++) shifted += String.fromCharCode(t.charCodeAt(i) - 3);
  t = atob(shifted.split('').reverse().join(''));
  try { t = decodeURIComponent(escape(t)); } catch (_) {}
  return JSON.parse(t);
}

async function extractVoe(embedUrl, referer) {
  var page = await httpText(embedUrl, { Referer: referer || '' });
  // voe.sx answers with a JS redirect to the current mirror domain.
  var hop = /window\.location\.href\s*=\s*'(https?:\/\/[^']+\/e\/[^']+)'/.exec(page.text);
  if (hop && !/application\/json/.test(page.text)) page = await httpText(hop[1], { Referer: embedUrl });
  var m = /<script type="application\/json">\s*\[\s*"([^"]+)"/.exec(page.text);
  if (!m) return [];
  var data = voeDecode(m[1]);
  var origin = originOf(page.url);
  var headers = { Referer: origin + '/', Origin: origin, 'User-Agent': BROWSER_UA };
  var subs = (Array.isArray(data.captions) ? data.captions : []).map(function (c) {
    return { url: absoluteUrl(c.file || c.src, origin), language: languageCode(c.label || c.language), name: c.label || 'Subtitle', headers: headers };
  }).filter(function (s) { return /^https?:/.test(s.url); });
  var label = data.title || '';
  var out = [];
  if (data.source) out.push({ url: data.source, type: 'm3u8', quality: qualityFromText(label), headers: headers, subtitles: subs, host: 'VOE', label: label });
  if (data.direct_access_allowed && data.direct_access_url) out.push({ url: data.direct_access_url, type: 'mp4', quality: qualityFromText(label), headers: headers, subtitles: subs, host: 'VOE MP4', label: label });
  return out;
}

// --- StreamWish / VidHide / FileMoon family (packed jwplayer page, "var links={hls2,hls3,hls4}") ---
var HG_REDIRECT_HOSTS = ['hglink.to', 'dhcplay.com', 'hgcloud.to'];
async function extractPackedPlayer(embedUrl, referer) {
  var url = embedUrl;
  // hglink.to & co. only hold a JS hop to a random mirror; go to the mirror directly.
  if (HG_REDIRECT_HOSTS.indexOf(hostOf(url)) >= 0) url = url.replace(/^https?:\/\/[^/]+/, 'https://hanerix.com');
  // FileMoon-style /d/ download pages share the /e/ player (VidHide keeps its /v/ player).
  url = url.replace(/\/(?:d|f|download)\/([a-z0-9]{8,})/i, '/e/$1');
  var page = await httpText(url, { Referer: referer || '' });
  // An unknown host may be a VOE mirror (redirect stub or encoded JSON config).
  if (/<script type="application\/json">\s*\["|VOE \|/.test(page.text) || /window\.location\.href\s*=\s*'https?:\/\/[^']+\/e\/[^']+'/.test(page.text)) {
    return extractVoe(url, referer);
  }
  var origin = originOf(page.url);
  var code = expandPacked(page.text);
  var title = decodeEntities((/<title>([^<]*)<\/title>/i.exec(page.text) || [])[1] || '');
  var headers = { Referer: origin + '/', Origin: origin, 'User-Agent': BROWSER_UA };
  var subs = jwSubtitles(code, origin, headers);
  var urls = [];
  var links = /links\s*=\s*(\{[^}]*\})/.exec(code);
  if (links) {
    try {
      var obj = JSON.parse(links[1]);
      ['hls4', 'hls3', 'hls2'].forEach(function (k) { if (obj[k]) urls.push(absoluteUrl(obj[k], page.url)); });
    } catch (_) {}
  }
  var re = /(?:file|src)\s*:\s*["']([^"']+\.(?:m3u8|txt|mp4)(?:\?[^"']*)?)["']/gi;
  var m;
  while ((m = re.exec(code))) urls.push(absoluteUrl(m[1], page.url));
  urls = urls.filter(function (u, i) { return /^https?:/.test(u) && urls.indexOf(u) === i && !/\.(?:jpg|png|vtt)(\?|$)/i.test(u); });
  return urls.map(function (u) {
    return { url: u, type: /\.mp4(\?|$)/i.test(u) ? 'mp4' : 'm3u8', quality: qualityFromText(title), headers: headers, subtitles: subs, host: hostLabel(origin), label: title };
  });
}

// --- Vidmoly (plain jwplayer sources:[{file:'...m3u8'}]) ---
async function extractVidmoly(embedUrl, referer) {
  var id = (/(?:embed-|\/[wv]\/)([a-z0-9]+)/i.exec(embedUrl) || [])[1];
  if (!id) return [];
  // vidmoly.to/.me/.net/.org all forward to vidmoly.biz; ask it directly.
  var candidates = ['https://vidmoly.biz/embed-' + id + '.html'];
  if (hostOf(embedUrl) !== 'vidmoly.biz') candidates.push(embedUrl.replace(/^\/\//, 'https://'));
  for (var i = 0; i < candidates.length; i++) {
    try {
      var page = await httpText(candidates[i], { Referer: referer || '' }, 9000);
      var file = /sources\s*:\s*\[\s*\{\s*file\s*:\s*["']([^"']+)["']/.exec(page.text);
      if (!file) continue;
      var origin = originOf(page.url);
      var headers = { Referer: origin + '/', Origin: origin, 'User-Agent': BROWSER_UA };
      var title = decodeEntities((/<title>([^<]*)<\/title>/i.exec(page.text) || [])[1] || '');
      return [{ url: absoluteUrl(file[1], page.url), type: /\.mp4(\?|$)/i.test(file[1]) ? 'mp4' : 'm3u8', quality: qualityFromText(title), headers: headers,
        subtitles: jwSubtitles(page.text, origin, headers), host: 'Vidmoly', label: title }];
    } catch (_) {}
  }
  return [];
}

// --- Streamtape: the real link is assembled from string pieces into #robotlink/#ideoolink ---
async function extractStreamtape(embedUrl, referer) {
  var id = (/\/(?:e|v)\/([A-Za-z0-9]+)/.exec(embedUrl) || [])[1];
  if (!id) return [];
  var page = await httpText('https://streamtape.com/e/' + id + '/', { Referer: referer || '' });
  if (/Video not found/i.test(page.text)) return [];
  var re = /innerHTML\s*=\s*(["'])(.*?)\1\s*\+\s*(?:''\s*\+\s*)?\('([^']+)'\)((?:\.substring\(\d+\))+)/g;
  var m, last = '';
  while ((m = re.exec(page.text))) {
    var tail = m[3];
    (m[4].match(/\d+/g) || []).forEach(function (n) { tail = tail.substring(parseInt(n, 10)); });
    last = m[2] + tail;
  }
  if (!last) return [];
  var getUrl = 'https:' + (last.indexOf('//') === 0 ? last : '/' + last) + '&stream=1';
  var headers = { Referer: 'https://streamtape.com/', 'User-Agent': BROWSER_UA };
  var finalUrl = getUrl;
  try {
    var res = await httpGet(getUrl, { headers: headers, redirect: 'manual' }, 8000);
    var loc = res.headers.get('location');
    if (loc) finalUrl = absoluteUrl(loc, getUrl);
  } catch (_) {}
  var title = decodeEntities((/<meta name="og:title" content="([^"]*)"/i.exec(page.text) || /<title>([^<]*)/i.exec(page.text) || [])[1] || '');
  return [{ url: finalUrl, type: 'mp4', quality: qualityFromText(title), headers: headers, subtitles: [], host: 'Streamtape', label: title }];
}

// --- MixDrop: packed MDCore.wurl ---
async function extractMixdrop(embedUrl, referer) {
  var id = (/\/(?:e|f)\/([a-z0-9]+)/i.exec(embedUrl) || [])[1];
  if (!id) return [];
  var page = await httpText(originOf(embedUrl) + '/e/' + id, { Referer: referer || '' });
  var code = expandPacked(page.text);
  var wurl = /MDCore\.wurl\s*=\s*"([^"]+)"/.exec(code);
  if (!wurl) return [];
  var origin = originOf(page.url);
  var headers = { Referer: origin + '/', 'User-Agent': BROWSER_UA };
  var subs = [];
  var remote = /MDCore\.remotesub\s*=\s*"([^"]+)"/.exec(code);
  if (remote && /^https?:|^\/\//.test(remote[1])) subs.push({ url: absoluteUrl(remote[1], origin), language: 'en', name: 'Subtitle', headers: headers });
  var title = decodeEntities((/<title>([^<]*)<\/title>/i.exec(page.text) || [])[1] || '');
  return [{ url: absoluteUrl(wurl[1], origin), type: 'mp4', quality: qualityFromText(title), headers: headers, subtitles: subs, host: 'MixDrop', label: title }];
}

// --- DoodStream (dood.*, doods.pro, playmogo.com, d0000d...): /pass_md5/ + random tail + token ---
async function extractDood(embedUrl, referer) {
  var id = (/\/(?:e|d)\/([a-z0-9]+)/i.exec(embedUrl) || [])[1];
  if (!id) return [];
  var page = await httpText(originOf(embedUrl) + '/e/' + id, { Referer: referer || '' });
  var pass = /\$\.get\('(\/pass_md5\/[^']+)'/.exec(page.text);
  var token = /token=([a-z0-9]+)/i.exec(page.text);
  if (!pass || !token) return [];
  var origin = originOf(page.url);
  var base = (await httpText(origin + pass[1], { Referer: page.url }, 8000)).text.trim();
  if (!/^https?:\/\//.test(base)) return [];
  var chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  var tail = '';
  for (var i = 0; i < 10; i++) tail += chars.charAt(Math.floor(Math.random() * chars.length));
  var title = decodeEntities((/<title>([^<]*)<\/title>/i.exec(page.text) || [])[1] || '').replace(/\s*-\s*DoodStream.*$/i, '');
  var headers = { Referer: origin + '/', 'User-Agent': BROWSER_UA };
  return [{ url: base + tail + '?token=' + token[1] + '&expiry=' + Date.now(), type: 'mp4', quality: qualityFromText(title), headers: headers, subtitles: [], host: 'DoodStream', label: title }];
}

// --- ok.ru: data-options -> flashvars.metadata (HLS manifest + MP4 renditions) ---
async function extractOkru(embedUrl) {
  var id = (/videoembed\/(\d+)/.exec(embedUrl) || /video\/(\d+)/.exec(embedUrl) || [])[1];
  if (!id) return [];
  var page = await httpText('https://ok.ru/videoembed/' + id, {});
  var opt = /data-options="([^"]+)"/.exec(page.text);
  if (!opt) return [];
  var options = JSON.parse(decodeEntities(opt[1]));
  var meta = options.flashvars && options.flashvars.metadata;
  if (typeof meta === 'string') meta = JSON.parse(meta);
  // Deleted/blocked videos carry no movie status "OK" and no URLs.
  if (!meta || !meta.movie || meta.movie.status !== 'OK') return [];
  var title = meta.movie.title || '';
  var headers = { Referer: 'https://ok.ru/', 'User-Agent': BROWSER_UA };
  var out = [];
  // ok.ru signs its CDN URLs for this client; some CDN pools (vkuser.net) are unreachable from
  // some networks, so the signed metadata is trusted instead of probing the CDN (trusted: true).
  if (meta.hlsManifestUrl) out.push({ url: meta.hlsManifestUrl, type: 'm3u8', quality: '', headers: headers, subtitles: [], host: 'OK.ru', label: title, trusted: true });
  var names = { full: '1080p', hd: '720p', sd: '480p', low: '360p', lowest: '240p', mobile: '144p' };
  var videos = (meta.videos || []).filter(function (v) { return v && v.url && names[v.name]; });
  if (videos.length) {
    var best = videos[videos.length - 1];
    out.push({ url: best.url, type: 'mp4', quality: names[best.name], headers: headers, subtitles: [], host: 'OK.ru MP4', label: title, trusted: true });
  }
  return out;
}

// --- Vimeo player: /video/{id}/config -> HLS CDN url + text tracks ---
async function extractVimeo(embedUrl, referer) {
  if (/\.m3u8(\?|$)/.test(embedUrl)) return [{ url: embedUrl, type: 'm3u8', quality: '', headers: { 'User-Agent': BROWSER_UA }, subtitles: [], host: 'Vimeo', label: '' }];
  var id = (/video\/(\d+)/.exec(embedUrl) || [])[1];
  if (!id) return [];
  var res = await httpGet('https://player.vimeo.com/video/' + id + '/config', { headers: { Referer: referer || 'https://player.vimeo.com/' } }, 9000);
  if (!res.ok) return [];
  var cfg = await res.json();
  var hls = cfg && cfg.request && cfg.request.files && cfg.request.files.hls;
  if (!hls || !hls.cdns) return [];
  var cdn = hls.cdns[hls.default_cdn] || hls.cdns[Object.keys(hls.cdns)[0]];
  if (!cdn || !cdn.url) return [];
  var headers = { Referer: 'https://player.vimeo.com/', 'User-Agent': BROWSER_UA };
  var subs = ((cfg.request && cfg.request.text_tracks) || []).map(function (t) {
    return { url: absoluteUrl(t.url, 'https://player.vimeo.com'), language: languageCode(t.lang), name: t.label || t.lang || 'Subtitle', headers: headers };
  });
  return [{ url: cdn.url, type: 'm3u8', quality: '', headers: headers, subtitles: subs, host: 'Vimeo', label: (cfg.video && cfg.video.title) || '' }];
}

// --- GXPlayer (watch.gxplayer.xyz/watch?v=ID): page JSON -> /m3u8/{uid}/{md5}/master.txt ---
async function extractGxplayer(embedUrl, referer) {
  var page = await httpText(embedUrl, { Referer: referer || '' });
  var m = /var video\s*=\s*(\{[\s\S]*?\});/.exec(page.text);
  if (!m) return [];
  var video = JSON.parse(m[1]);
  if (!video.uid || !video.md5 || String(video.status) !== '1') return [];
  var origin = originOf(page.url);
  var url = origin + '/m3u8/' + video.uid + '/' + video.md5 + '/master.txt?s=1&id=' + video.id + '&cache=' + video.status;
  var headers = { Referer: page.url, Origin: origin, 'User-Agent': BROWSER_UA };
  var subs = [];
  if (Array.isArray(video.subtitles)) video.subtitles.forEach(function (s) {
    if (s && s.file) subs.push({ url: absoluteUrl(s.file, origin), language: languageCode(s.label), name: s.label || 'Subtitle', headers: headers });
  });
  return [{ url: url, type: 'm3u8', quality: qualityFromText(video.title), headers: headers, subtitles: subs, host: 'GXPlayer', label: video.title || '' }];
}

function hostLabel(url) {
  var h = hostOf(url);
  return h ? h.split('.').slice(-2, -1)[0].replace(/^./, function (c) { return c.toUpperCase(); }) : 'Embed';
}

// Pick the extractor from the embed host; unknown hosts get the generic packed-player reader.
function extractorFor(url) {
  var h = hostOf(url);
  if (/(^|\.)ok\.ru$/.test(h)) return extractOkru;
  if (/vimeo\.com$/.test(h)) return extractVimeo;
  if (/vidmoly\./.test(h)) return extractVidmoly;
  if (/streamtape|strtape|stape|tapecontent|streamta\.pe/.test(h)) return extractStreamtape;
  if (/mixdrop|m1xdrop|mxdrop/.test(h)) return extractMixdrop;
  if (/^dood|^d0+d|doods\.|playmogo|ds2play|dooood|vidply/.test(h)) return extractDood;
  if (/gxplayer/.test(h)) return extractGxplayer;
  if (/(^|\.)voe\.sx$|embedshare\.xyz$/.test(h)) return extractVoe;
  return extractPackedPlayer;
}

// Resolve one embed into live streams (dead/expired links are dropped).
async function resolveEmbed(url, referer) {
  if (/\.(m3u8)(\?|$)/i.test(url) && !/vimeo/.test(url)) {
    var direct = { url: url, type: 'm3u8', quality: '', headers: { 'User-Agent': BROWSER_UA }, subtitles: [], host: hostLabel(url), label: '' };
    return (await probeMedia(direct)) ? [direct] : [];
  }
  try {
    var streams = await withTimeout(extractorFor(url)(url, referer), 15000);
    var checks = await Promise.all(streams.map(function (s) { return s.trusted ? true : probeMedia(s); }));
    return streams.filter(function (s, i) { return checks[i]; });
  } catch (_) {
    return [];
  }
}

// ---------------------------------------------------------------------------
// TMDB + title matching helpers
// ---------------------------------------------------------------------------

var TMDB_KEY = (typeof globalThis !== 'undefined' && typeof globalThis.TMDB_API_KEY === 'string' && globalThis.TMDB_API_KEY.trim())
  || '439c478a771f35c05022f9feabcca01c';

function tmdbGet(path) {
  var sep = path.indexOf('?') >= 0 ? '&' : '?';
  return httpGet('https://api.themoviedb.org/3' + path + sep + 'api_key=' + TMDB_KEY, { headers: { Accept: 'application/json' } }, 9000)
    .then(function (res) { if (!res.ok) throw new Error('TMDB ' + res.status); return res.json(); });
}

// Lowercase ASCII words only: "Dilwale Dulhania Le Jayenge!" -> "dilwale dulhania le jayenge".
function normTitle(s) {
  return decodeEntities(s).toLowerCase()
    .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/&/g, ' and ').replace(/['\u2019`.]/g, '')
    .replace(/[^a-z0-9]+/g, ' ').trim();
}

// Generic hoster page titles ("Embed", "Loading...") add nothing to the stream title.
function streamTitle(base, s) {
  var bits = [base];
  var label = decodeEntities(s.label || '').replace(/%20/g, ' ').trim();
  if (label.length >= 6 && !/^(embed|loading|watch|video)\b/i.test(label) && normTitle(label) !== normTitle(base)) bits.push(label.slice(0, 120));
  return bits.join('\n');
}

function uniq(list) {
  return list.filter(function (x, i) { return x && list.indexOf(x) === i; });
}

// ---------------------------------------------------------------------------
// TamilGun: search page lists /video/{slug}/ cards ("Leo HD"); the post embeds
//  - play.playallu.xyz/play/v1/{id}  (PlayHQ player: CryptoJS AES "Salted__" hex blobs)
//  - player3.spirituallifewell.com/embed/{id} (Next.js page listing direct HLS + other embeds)
// ---------------------------------------------------------------------------

var CryptoJS = require('crypto-js');
var SITE = 'https://tamilgun.now';
var PROVIDER = 'TamilGun';
// Passphrases baked into the PlayHQ player script (plhq "LoadPlay").
var PLAYHQ_KEYS = {
  idFile: 'jcLycoRJT6OWjoWspgLMOZwS3aSS0lEn',
  idUser: 'PZZ3J3LDbLT0GY7qSA5wW5vchqgpO36O',
  request: 'vlVbUQhkOhoSfyteyzGeeDzU0BHoeTyZ',
  requestSalt: 'KRWN3AdgmxEMcd2vLN1ju9qKe8Feco5h',
  response: 'oJwmvmVBajMaRCTklxbfjavpQO7SZpsL'
};

// OpenSSL-style "Salted__" AES, hex encoded (what the player calls f0001/f0002).
function aesEncryptHex(text, pass) {
  var b64 = CryptoJS.AES.encrypt(text, pass).toString();
  return CryptoJS.enc.Base64.parse(b64).toString(CryptoJS.enc.Hex);
}
function aesDecryptHex(hex, pass) {
  var b64 = CryptoJS.enc.Hex.parse(hex).toString(CryptoJS.enc.Base64);
  return CryptoJS.AES.decrypt(b64, pass).toString(CryptoJS.enc.Utf8);
}

async function resolvePlayallu(embedUrl) {
  var page = await httpText(embedUrl, { Referer: SITE + '/' });
  var idFile = /idfile_enc\s*=\s*"([0-9a-f]+)"/.exec(page.text);
  var idUser = /idUser_enc\s*=\s*"([0-9a-f]+)"/.exec(page.text);
  var api = /DOMAIN_API\s*=\s*'([^']+)'/.exec(page.text);
  if (!idFile || !idUser || !api) return [];
  var title = decodeEntities((/<title>([^<]*)<\/title>/i.exec(page.text) || [])[1] || '');
  var payload = aesEncryptHex(JSON.stringify({
    idfile: aesDecryptHex(idFile[1], PLAYHQ_KEYS.idFile),
    iduser: aesDecryptHex(idUser[1], PLAYHQ_KEYS.idUser),
    domain_play: SITE,
    platform: 'Win32',
    hlsSupport: true,
    jwplayer: { Browser: { chrome: true }, OS: { windows: true }, Features: { mediaSource: true } }
  }), PLAYHQ_KEYS.request);
  var signature = CryptoJS.MD5(payload + PLAYHQ_KEYS.requestSalt).toString();
  var res = await httpGet(api[1] + '/playiframe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8', 'X-Requested-With': 'XMLHttpRequest', Origin: originOf(embedUrl), Referer: embedUrl },
    body: 'data=' + encodeURIComponent(payload + '|' + signature)
  }, 10000);
  if (!res.ok) return [];
  var data = await res.json();
  if (!data || data.status !== 1 || data.type !== 'url-m3u8-encv1' || !data.data) return [];
  var url = aesDecryptHex(data.data, PLAYHQ_KEYS.response);
  if (!/^https?:\/\//.test(url)) return [];
  // The player switches to no-referrer before playback; the playlist needs no headers.
  var stream = { url: url, type: 'm3u8', quality: qualityFromText(title), headers: { 'User-Agent': BROWSER_UA }, subtitles: [], host: 'PlayHQ', label: title };
  return (await probeMedia(stream)) ? [stream] : [];
}

// spirituallifewell "/embed/{id}": __NEXT_DATA__.props.pageProps.moviesRedis = {id: {name, urlStream, type}}
async function resolveSpiritualPlayer(embedUrl) {
  var page = await httpText(embedUrl, { Referer: SITE + '/' });
  var m = /<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/.exec(page.text);
  if (!m) return { streams: [], embeds: [] };
  var servers = ((JSON.parse(m[1]).props || {}).pageProps || {}).moviesRedis || {};
  // "direct" entries are HLS on the player's CDN and need the player as Referer/Origin;
  // "embed" entries are other players (usually playallu) that still have to be resolved.
  var origin = originOf(page.url);
  var headers = { Referer: origin + '/', Origin: origin, 'User-Agent': BROWSER_UA };
  var direct = [], embeds = [];
  Object.keys(servers).forEach(function (k) {
    var srv = servers[k] || {};
    if (!srv.urlStream) return;
    if (srv.type === 'direct') direct.push(srv.urlStream);
    else embeds.push(srv.urlStream);
  });
  var candidates = uniq(direct).map(function (u) {
    return { url: u, type: /\.mp4(\?|$)/i.test(u) ? 'mp4' : 'm3u8', quality: qualityFromText(u), headers: headers, subtitles: [], host: hostLabel(u), label: '' };
  });
  var alive = await Promise.all(candidates.map(probeMedia));
  return { streams: candidates.filter(function (c, i) { return alive[i]; }), embeds: uniq(embeds) };
}

async function searchSite(query) {
  var page = await httpText(SITE + '/?s=' + encodeURIComponent(query), {}, 10000).catch(function () { return null; });
  if (!page) return [];
  var out = [];
  var re = /<a href="(https:\/\/tamilgun\.[a-z]+\/video\/[^"]+\/)" class="image-link">[\s\S]*?alt="([^"]*)"/g;
  var m;
  while ((m = re.exec(page.text))) out.push({ url: m[1], title: decodeEntities(m[2]) });
  return out;
}

// "Leo HD" / "Maargan HQ" / "Napoleon (2023) Tamil Dubbed" -> "leo" / "maargan" / "napoleon"
function cardName(title) {
  return normTitle(title)
    .replace(/\b(19|20)\d{2}\b/g, ' ')
    .replace(/\b(hd|hq|4k|uhd|dvdrip|predvd|hdrip|webrip|tamil|dubbed|movie|full|new|original|print|tc|ts)\b/g, ' ')
    .replace(/\s+/g, ' ').trim();
}

// The post must be the same release: its description or publish date has to fit the TMDB year.
function postMatchesYear(html, year) {
  var desc = decodeEntities((/property="og:description" content="([^"]*)"/.exec(html) || [])[1] || '');
  var years = (desc.match(/\b(19|20)\d{2}\b/g) || []).map(Number);
  if (years.indexOf(year) >= 0) return true;
  if (years.some(function (y) { return Math.abs(y - year) > 1; })) return false;
  var published = parseInt(((/"datePublished":"(\d{4})/.exec(html) || [])[1]) || '0', 10);
  return published >= year && published <= year + 4;
}

// Like Promise.all over arrays of streams, but once one embed has produced streams the others
// get only graceMs more: a hanging mirror (e.g. tamils.life) must not hold back a ready answer.
function settleSoon(tasks, graceMs) {
  return new Promise(function (resolve) {
    var results = tasks.map(function () { return []; });
    var left = tasks.length;
    var timer = null;
    function done() { if (timer) clearTimeout(timer); resolve(results.slice()); }
    if (!left) return done();
    tasks.forEach(function (t, i) {
      Promise.resolve(t).catch(function () { return []; }).then(function (r) {
        results[i] = r || [];
        left--;
        if (!left) return done();
        if (results[i].length && !timer) timer = setTimeout(done, graceMs);
      });
    });
  });
}

async function getStreams(tmdbId, mediaType, season, episode) {
  if (mediaType !== 'movie') return [];
  var id = String(tmdbId || '').replace(/^tmdb:/, '');
  if (!/^\d+$/.test(id)) return [];
  try {
    var info = await tmdbGet('/movie/' + id);
    var year = parseInt(String(info.release_date || '').slice(0, 4), 10) || 0;
    var names = uniq([normTitle(info.title), normTitle(info.original_title)]);
    var queries = uniq([info.title, /^[\x00-\x7f]+$/.test(info.original_title || '') ? info.original_title : '']);
    var cards = [].concat.apply([], await Promise.all(queries.map(searchSite)));
    cards = cards.filter(function (c, i) {
      return names.indexOf(cardName(c.title)) >= 0 && cards.findIndex(function (d) { return d.url === c.url; }) === i;
    }).slice(0, 3);

    var results = await Promise.all(cards.map(async function (card) {
      var page = await httpText(card.url, {}, 10000).catch(function () { return null; });
      if (!page || !postMatchesYear(page.text, year)) return [];
      var embeds = collectEmbedUrls(page.text, card.url);
      // Expand the spirituallifewell server list into direct streams + further embeds.
      var direct = [];
      var expanded = await Promise.all(embeds.map(async function (u) {
        if (!/spirituallifewell\.com\/embed\//.test(u)) return [u];
        var list = await resolveSpiritualPlayer(u).catch(function () { return { streams: [], embeds: [] }; });
        direct = direct.concat(list.streams);
        return list.embeds;
      }));
      var urls = uniq([].concat.apply([], expanded)).filter(function (u) { return !/spirituallifewell\.com\/(?:videos|embed)\//.test(u); });
      var resolved = await settleSoon(urls.map(function (u) {
        return /playallu\./.test(u) ? resolvePlayallu(u).catch(function () { return []; }) : resolveEmbed(u, SITE + '/');
      }), 1500);
      return direct.concat([].concat.apply([], resolved)).map(function (s) {
        return {
          name: PROVIDER + ' · ' + s.host + ' · Tamil',
          title: streamTitle(card.title + ' (' + year + ')', s),
          url: s.url,
          type: s.type,
          quality: s.quality || 'Auto',
          language: 'ta',
          provider: PROVIDER,
          headers: s.headers,
          subtitles: s.subtitles
        };
      });
    }));
    var out = [].concat.apply([], results);
    return out.filter(function (s, i) { return out.findIndex(function (t) { return t.url === s.url; }) === i; });
  } catch (_) {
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
