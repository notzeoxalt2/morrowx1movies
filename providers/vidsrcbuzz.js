// VidSrc.buzz 1.0.0 (2026-12) — the player behind 2embed.cc's default server
// (vidsrc.buzz, mirror videm.buzz). The embed page carries a signed query token; its
// api.php lists servers, mints a playable /_stream proxy URL per server and serves
// subtitles. Servers are filled in progressively ("more": true), so the list is polled
// a few times. Every playlist is fetched once to confirm it is a real HLS manifest.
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

const BUZZ_NAME = 'VidSrc.buzz';
const BUZZ_HOSTS = ['https://vidsrc.buzz', 'https://videm.buzz'];
const BUZZ_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

async function buzzFetch(url, options, timeoutMs) {
  let timer;
  try {
    return await Promise.race([
      fetch(url, Object.assign({ timeoutMs: timeoutMs || 10000 }, options || {})),
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('timeout')), timeoutMs || 10000); })
    ]);
  } finally { if (timer !== undefined) clearTimeout(timer); }
}
const buzzSleep = ms => new Promise(r => setTimeout(r, ms));
const BUZZ_SOFT_MS = 3000;
const BUZZ_HARD_MS = 5000;

function buzzLang(label) {
  const l = String(label || '').toLowerCase();
  const map = { english: 'en', hindi: 'hi', spanish: 'es', french: 'fr', german: 'de', italian: 'it', portuguese: 'pt', arabic: 'ar', russian: 'ru', turkish: 'tr', japanese: 'ja', korean: 'ko', chinese: 'zh', dutch: 'nl', polish: 'pl', indonesian: 'id', tamil: 'ta', telugu: 'te', kannada: 'kn', malayalam: 'ml', bengali: 'bn', marathi: 'mr' };
  for (const k of Object.keys(map)) if (l.indexOf(k) === 0) return map[k];
  return 'und';
}

function buzzQuality(manifest) {
  let best = 0;
  for (const m of manifest.matchAll(/RESOLUTION=\d+x(\d+)/g)) best = Math.max(best, Number(m[1]));
  if (!best) { const m = manifest.match(/\/(2160|1080|720|480|360)\//); if (m) best = Number(m[1]); }
  if (best >= 1600) return '2160p';
  if (best >= 790) return '1080p';
  if (best >= 520) return '720p';
  if (best >= 340) return '480p';
  return best ? best + 'p' : 'Auto';
}

async function buzzFromHost(host, isTv, id, s, e) {
  const started = Date.now();
  const embed = host + (isTv ? '/embed/tv/' + id + '/' + s + '/' + e : '/embed/movie/' + id);
  const pageHeaders = { 'User-Agent': BUZZ_UA, Accept: 'text/html,application/xhtml+xml,*/*;q=0.8', 'Accept-Language': 'en-US,en;q=0.9', Referer: 'https://www.2embed.cc/' };
  let page = await buzzFetch(embed, { headers: pageHeaders }, 4000);
  if (page.status === 403 || page.status === 429) { await buzzSleep(800); page = await buzzFetch(embed, { headers: pageHeaders }, 4000); }
  if (!page.ok) return null;
  const html = await page.text();
  const qm = html.match(/var Q\s*=\s*(\{[\s\S]*?\});\s/);
  if (!qm) return null;
  const Q = JSON.parse(qm[1]);
  if (!Q || !Q.id || !Q.t) return null;
  const base = host + (((html.match(/<base href="([^"]+)"/) || [])[1]) || '/');
  const api = base + 'api.php?';
  const qs = 'type=' + Q.type + '&id=' + encodeURIComponent(Q.id) + '&s=' + Q.s + '&e=' + Q.e + '&t=' + encodeURIComponent(Q.t);
  const headers = { 'User-Agent': BUZZ_UA, Referer: embed };
  // Speed (2026-12): subtitles load in parallel; each server is played as soon as a poll lists
  // it (the list keeps growing while the site harvests), and the provider returns at
  // BUZZ_SOFT_MS with the servers ready by then (later ones are skipped).
  const subsP = buzzFetch(api + 'a=subs&' + qs, { headers }, 3000).then(r => r.ok ? r.json() : null).then(j =>
    (j && Array.isArray(j.subs) ? j.subs : []).filter(x => x && x.ref).slice(0, 25)
      .map(x => ({ url: api + 'a=sub&ref=' + encodeURIComponent(x.ref), name: x.label || x.lang || 'Subtitles', language: buzzLang(x.lang || x.label), headers }))).catch(() => []);
  let title = '';
  const played = {};
  const results = [];
  const jobs = [];
  const takeServers = (list) => {
    for (const server of (list || []).slice(0, 12)) {
      const key = server && server.ref;
      if (!key || played[key]) continue;
      played[key] = true;
      jobs.push(buzzPlay(server).then(r => { if (r) results.push(r); }));
    }
  };
  const buzzPlay = async server => {
    try {
      const r = await buzzFetch(api + 'a=play&ref=' + encodeURIComponent(server.ref), { headers }, 3000);
      if (!r.ok) return null;
      const j = await r.json();
      if (!j || !j.url) return null;
      const url = /^https?:\/\//.test(j.url) ? j.url : host + (j.url.charAt(0) === '/' ? '' : '/') + j.url;
      const m = await buzzFetch(url, { headers }, 3000);
      if (!m.ok) return null;
      const body = (await m.text()).trim();
      if (!body.startsWith('#EXTM3U') || !/#EXTINF|#EXT-X-STREAM-INF/.test(body)) return null;
      const quality = buzzQuality(body);
      const lang = server.lang ? buzzLang(server.lang) : 'und';
      const label = String(server.name || 'Server').replace(/^Server\s+/i, '');
      return {
        name: BUZZ_NAME + ' · ' + label + (quality === '2160p' ? ' [4K]' : ''),
        url, type: 'm3u8', quality, language: lang, provider: BUZZ_NAME, headers, _ref: server.ref
      };
    } catch (_) { return null; }
  };
  const titleOk = (info) => {
    title = String(info.title || '');
    // TV titles read "<Show> Season S Episode E"; reject anything else.
    return !isTv || new RegExp('Season\\s+' + s + '\\s+Episode\\s+' + e + '\\b', 'i').test(title);
  };
  let info = Q.ssr && Q.ssr.status === 'ok' ? Q.ssr : null;
  if (info && Array.isArray(info.servers)) { if (!titleOk(info)) return null; takeServers(info.servers); }
  // The server list grows while the site harvests sources; keep polling until the soft deadline.
  for (let i = 0; i < 4 && (!info || info.more || info.harvest) && Date.now() - started < BUZZ_SOFT_MS - 1200; i++) {
    if (i) await buzzSleep(results.length ? 800 : 1200);
    try {
      const r = await buzzFetch(api + 'a=sources&' + qs, { headers }, 3000);
      if (!r.ok) break;
      const j = await r.json();
      if (j.status === 'ok' && Array.isArray(j.servers)) {
        info = j;
        if (!titleOk(info)) return null;
        takeServers(info.servers);
      }
      if (!j.more && !j.harvest) break;
    } catch (_) { break; }
  }
  if (!info || !Array.isArray(info.servers) || !info.servers.length) return null;
  const allPlayed = Promise.all(jobs);
  await Promise.race([allPlayed, buzzSleep(Math.max(0, BUZZ_SOFT_MS - (Date.now() - started)))]);
  if (!results.length) await Promise.race([allPlayed, buzzSleep(Math.max(0, BUZZ_HARD_MS - (Date.now() - started)))]);
  const subtitles = await Promise.race([subsP, buzzSleep(300).then(() => [])]);
  // Keep the site's server order.
  const order = info.servers.map(x => x && x.ref);
  return results.slice().sort((a, b) => order.indexOf(a._ref) - order.indexOf(b._ref)).map(r => {
    delete r._ref;
    return Object.assign(r, { title: title || String(Q.id), subtitles });
  });
}

async function getStreams(tmdbId, mediaType, season, episode) {
  const id = String(tmdbId || '').replace(/^tmdb:/, '');
  const isTv = mediaType === 'tv' || mediaType === 'series';
  if (!/^\d+$/.test(id) || (!isTv && mediaType !== 'movie')) return [];
  const s = Number(season), e = Number(episode);
  if (isTv && (!(s >= 1) || !(e >= 1))) return [];
  for (const host of BUZZ_HOSTS) {
    try {
      const out = await buzzFromHost(host, isTv, id, s, e);
      if (out && out.length) return out;
    } catch (_) {}
  }
  return [];
}

module.exports = { getStreams };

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
