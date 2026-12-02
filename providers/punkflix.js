// Punkflix 1.0.0 (2026-12) — punkflix.net, the "Jennifer 4K" source of the Cinezo/VidQueen/VidGold
// player family (player.cinezo.live; used by cinezo.st, arrowtv.net, 111flix.net, sweetfox.st).
// One JSON per title: /movie/<tmdb>.json or /tv/<tmdb>/<s>/<e>.json with an HLS master
// (multi-audio, often Hindi + English), the original file as a remux URL, and VTT subtitles.
// The API and CDN only answer requests carrying the player's Origin/Referer.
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

const PUNK_API = 'https://punkflix.net';
const PUNK_PLAYER = 'https://player.cinezo.live';
const PUNK_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const PUNK_LANGS = { hin: 'Hindi', hi: 'Hindi', eng: 'English', en: 'English', tam: 'Tamil', tel: 'Telugu', mal: 'Malayalam', kan: 'Kannada', ben: 'Bengali', jpn: 'Japanese', kor: 'Korean', spa: 'Spanish', fre: 'French', fra: 'French', ger: 'German', deu: 'German', ita: 'Italian', rus: 'Russian', chi: 'Chinese', zho: 'Chinese' };

async function punkFetch(url, options, timeoutMs) {
    let timer;
    try {
        return await Promise.race([
            fetch(url, options),
            new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Punkflix request timed out')), timeoutMs || 10000); })
        ]);
    } finally { if (timer !== undefined) clearTimeout(timer); }
}

function punkQuality(resolution) {
    const m = String(resolution || '').match(/(\d+)\s*x\s*(\d+)/);
    if (!m) return 'Auto';
    const w = Number(m[1]), h = Number(m[2]);
    if (w >= 3200 || h >= 1500) return '2160p';
    if (w >= 1800 || h >= 1000) return '1080p';
    if (w >= 1200 || h >= 700) return '720p';
    if (w >= 800 || h >= 470) return '480p';
    return h + 'p';
}

function punkLangName(code) {
    const c = String(code || '').toLowerCase();
    return PUNK_LANGS[c] || (c && c !== 'und' ? c.toUpperCase() : '');
}

async function getStreams(id, mediaType, season, episode) {
    const type = mediaType === 'movie' ? 'movie' : (mediaType === 'tv' || mediaType === 'series') ? 'tv' : null;
    const tmdb = String(id || '').replace(/^tmdb:/, '');
    if (!type || !/^\d+$/.test(tmdb)) return [];
    const s = Number(season), e = Number(episode);
    if (type === 'tv' && (!(s >= 0) || !(e >= 1))) return [];
    const headers = { 'User-Agent': PUNK_UA, Origin: PUNK_PLAYER, Referer: PUNK_PLAYER + '/' };
    try {
        const apiUrl = PUNK_API + (type === 'tv' ? '/tv/' + tmdb + '/' + s + '/' + e + '.json' : '/movie/' + tmdb + '.json');
        const res = await punkFetch(apiUrl, { headers: Object.assign({ Accept: 'application/json' }, headers) }, 10000);
        if (!res.ok) return [];
        const data = await res.json();
        if (!data || !data.stream) return [];
        // TV answers carry their own season/episode: never return a different episode.
        if (type === 'tv' && (data.season != null && Number(data.season) !== s || data.episode != null && Number(data.episode) !== e)) return [];
        const quality = punkQuality(data.quality && data.quality.resolution);
        const audio = Array.isArray(data.audio) ? Array.from(new Set(data.audio.map(a => punkLangName(a.language)).filter(Boolean))) : [];
        const defaultAudio = (Array.isArray(data.audio) ? data.audio.find(a => a.default) || data.audio[0] : null) || {};
        const language = { hin: 'hi', eng: 'en' }[String(defaultAudio.language || '').toLowerCase()] || 'und';
        const subtitles = (Array.isArray(data.subtitles) ? data.subtitles : []).filter(t => /^https?:\/\//i.test(String(t.url || ''))).map(t => ({
            url: t.url, language: String(t.language || 'und'), name: (punkLangName(t.language) || 'Subtitle') + (t.title && t.title !== punkLangName(t.language) ? ' (' + t.title + ')' : ''), headers
        }));
        const label = (type === 'tv' ? (data.series ? data.series + ' ' : '') + 'S' + s + ' E' + e + (data.title ? ' · ' + data.title : '') : (data.title || '') + (data.year ? ' (' + data.year + ')' : ''));
        const minutes = data.duration_ms ? Math.round(data.duration_ms / 60000) + ' min' : '';
        const details = [quality + (quality === '2160p' ? ' (4K)' : ''), data.quality && data.quality.video_codec ? String(data.quality.video_codec).toUpperCase() : '', minutes, audio.length ? 'Audio: ' + audio.join(', ') : ''].filter(Boolean).join(' · ');
        const out = [];
        const hls = data.stream.hls || data.stream.original;
        if (hls) {
            // Drop dead links: the master playlist must answer with #EXTM3U.
            try {
                const pl = await punkFetch(hls, { headers }, 7000);
                const text = pl.ok ? (await pl.text()).replace(/^﻿/, '').trimStart() : '';
                if (text.startsWith('#EXTM3U')) {
                    out.push({ name: 'Punkflix · HLS · ' + quality, title: label + '\n' + details, url: hls, quality, type: 'm3u8', headers, subtitles, language, provider: 'Punkflix' });
                }
            } catch (_) { }
        }
        if (data.stream.remux && data.remux_playable !== false) {
            try {
                const probe = await punkFetch(data.stream.remux, { headers: Object.assign({ Range: 'bytes=0-1' }, headers) }, 7000);
                if (probe.status === 206 || probe.status === 200) {
                    const range = probe.headers.get('content-range') || '';
                    const size = Number((range.match(/\/(\d+)$/) || [])[1]) || 0;
                    const sizeLabel = size ? ' · ' + (size / 1073741824).toFixed(1) + ' GB' : '';
                    const container = String(data.container || 'mkv').toUpperCase();
                    out.push({ name: 'Punkflix · Original ' + container + ' · ' + quality, title: label + '\n' + details + sizeLabel, url: data.stream.remux, quality, type: container === 'MP4' || container === 'MOV' ? 'mp4' : 'mkv', headers, subtitles, language, provider: 'Punkflix' });
                }
            } catch (_) { }
        }
        return out;
    } catch (_) { return []; }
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
