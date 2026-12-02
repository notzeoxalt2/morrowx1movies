// DudeFilms 1.0.0 (2026-12) — dudefilms.tours: Hindi and dual-audio (Hindi + English/Telugu/Tamil)
// movies and web series, WEB-DL/BluRay 480p-1080p (some 4K).
// Flow: TMDB title -> WordPress REST search -> post sections per quality -> dflinks.cc archive
// page -> HubCloud file (per episode for series) -> HubCloud's link page -> pixeldrain / R2 / 10Gbps
// direct files. 10Gbps (Google) links play but ignore Range: marked seekable=false, listed last.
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

const DF_BASE = 'https://dudefilms.tours';
const DF_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const DF_TMDB_KEY = (typeof globalThis !== 'undefined' && globalThis.TMDB_API_KEY) || '439c478a771f35c05022f9feabcca01c';

function dfTimed(url, options, ms) {
    let timer;
    return Promise.race([
        fetch(url, Object.assign({ timeoutMs: ms }, options || {})),
        new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('DudeFilms timeout')), ms); })
    ]).finally(() => clearTimeout(timer));
}

async function dfText(url, referer, ms) {
    const res = await dfTimed(url, { headers: { 'User-Agent': DF_UA, Accept: 'text/html,application/json,*/*', Referer: referer || DF_BASE + '/' } }, ms || 8000);
    return res && res.ok ? await res.text() : '';
}

function dfDecode(s) {
    return String(s || '').replace(/<[^>]+>/g, ' ').replace(/&#8211;|&#8212;/g, '-').replace(/&#8217;|&#039;|&#39;/g, "'").replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
}

function dfNorm(s) {
    return String(s || '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').replace(/\b(the|a|an)\b/g, ' ').replace(/\s+/g, ' ').trim();
}

function dfQuality(s) {
    const t = String(s || '');
    if (/2160p|\b4k\b/i.test(t)) return '2160p';
    const m = t.match(/\b(1080|720|480)p\b/i);
    return m ? m[1] + 'p' : '';
}

// Post title "Name (Year) ..." or "Name (Season 04) ...": the part before the first bracket.
function dfPostName(title) {
    return dfNorm(String(title).split(/\(|\[|\{|\|/)[0]);
}

function dfSeasonFits(text, season) {
    const t = String(text);
    const range = t.match(/Season\s*0*(\d+)\s*[-–]\s*0*(\d+)/i) || t.match(/\bS0*(\d+)\s*[-–]\s*S?0*(\d+)\b/i);
    if (range) return season >= Number(range[1]) && season <= Number(range[2]);
    const one = t.match(/Season\s*0*(\d+)\b/i) || t.match(/\bS0*(\d+)\b/);
    return one ? Number(one[1]) === season : false;
}

// HubCloud file page -> link page (hubcloud.php) -> direct links.
async function dfHubcloud(url) {
    const page = await dfText(url, DF_BASE + '/', 7000).catch(() => '');
    if (!page) return null;
    const fileName = dfDecode((page.match(/<title>([^<]*)<\/title>/i) || [])[1] || '');
    let next = (page.match(/href="(https:\/\/[^"]*hubcloud\.php[^"]*)"/i) || [])[1] || (page.match(/var\s+url\s*=\s*'([^']+)'/) || [])[1];
    if (!next) return null;
    next = next.replace(/&amp;/g, '&');
    const links = await dfText(next, url, 8000).catch(() => '');
    if (!links) return null;
    const size = dfDecode((links.match(/File Size<i[^>]*>\s*([^<]+)/i) || links.match(/id="size"[^>]*>([^<]+)/i) || [])[1] || '');
    const out = [];
    const re = /href="(https:\/\/[^"]+)"/g;
    let m;
    while ((m = re.exec(links))) {
        const u = m[1].replace(/&amp;/g, '&');
        const pd = u.match(/pixeldrain\.(?:dev|net|com)\/(?:u|api\/file)\/([A-Za-z0-9]+)/i);
        if (pd) out.push({ url: 'https://pixeldrain.dev/api/file/' + pd[1], host: 'Pixeldrain' });
        else if (/\.r2\.cloudflarestorage\.com\//i.test(u)) out.push({ url: u, host: 'FSL R2' });
        // workers.dev mirrors answer only tiny ranges (403 for real playback): skipped.
        else if (/^https:\/\/(?:pixel|gpdl\d*)\.hubcloud\.[a-z]+\/\?id=/i.test(u)) out.push({ url: u, host: '10Gbps', google: true });
    }
    const seen = {};
    return { fileName, size, links: out.filter(x => !seen[x.url] && (seen[x.url] = 1)) };
}

// "10Gbps" buttons 302 through a worker to ".../dl.php?link=<Google video-downloads URL>".
async function dfGoogle(url) {
    let cur = url;
    for (let hop = 0; hop < 4; hop++) {
        const m = cur.match(/[?&]link=([^&]+)/);
        if (m && hop > 0) { try { return decodeURIComponent(m[1]); } catch (_) { return m[1]; } }
        let res;
        try { res = await dfTimed(cur, { headers: { 'User-Agent': DF_UA }, redirect: 'manual', noHedge: true }, 6000); } catch (_) { return ''; }
        const loc = res && res.headers && res.headers.get ? res.headers.get('location') : '';
        if (!(res.status >= 300 && res.status < 400 && loc)) return '';
        cur = /^https?:/i.test(loc) ? loc : new URL(loc, cur).toString();
    }
    return '';
}

// A direct file must answer a ranged GET with video bytes (dead mirrors answer 4xx or HTML).
async function dfAlive(url) {
    try {
        const res = await dfTimed(url, { headers: { 'User-Agent': DF_UA, Range: 'bytes=0-1' }, noHedge: true }, 5000);
        const type = String(res.headers.get('content-type') || '');
        return { ok: (res.status === 206 || res.status === 200) && !/text\/html/i.test(type), seekable: res.status === 206 };
    } catch (_) { return { ok: false, seekable: false }; }
}

async function getStreams(id, mediaType, season, episode) {
    const tmdb = String(id || '').replace(/^tmdb:/, '');
    const isTv = mediaType === 'tv' || mediaType === 'series';
    const s = Number(season), e = Number(episode);
    if (!/^\d+$/.test(tmdb) || (isTv && !(s >= 1 && e >= 1))) return [];
    try {
        const metaRes = await dfTimed('https://api.themoviedb.org/3/' + (isTv ? 'tv/' : 'movie/') + tmdb + '?api_key=' + DF_TMDB_KEY, { headers: { Accept: 'application/json' } }, 8000);
        const meta = metaRes.ok ? await metaRes.json() : null;
        const title = meta && (meta.title || meta.name);
        if (!title) return [];
        const year = Number(String(meta.release_date || meta.first_air_date || '').slice(0, 4));
        const wanted = dfNorm(title);
        const search = await dfText(DF_BASE + '/wp-json/wp/v2/posts?per_page=20&_fields=id,title,content&search=' + encodeURIComponent(title.replace(/[:&]/g, ' ')), null, 9000);
        let posts = [];
        try { posts = JSON.parse(search); } catch (_) { posts = []; }
        if (!Array.isArray(posts)) return [];
        posts = posts.filter(p => {
            const t = dfDecode(p.title && p.title.rendered);
            if (dfPostName(t) !== wanted) return false;
            if (isTv) return dfSeasonFits(t, s);
            if (/Season\s*\d/i.test(t)) return false;
            const y = Number((t.match(/\((\d{4})\)/) || [])[1]);
            return !y || !year || Math.abs(y - year) <= 1;
        }).slice(0, 2);
        if (!posts.length) return [];
        // Sections: a heading naming the release (quality, size), then dflinks buttons.
        const sections = [];
        posts.forEach(p => {
            const html = String(p.content && p.content.rendered || '');
            const re = /<(h[1-6]|p|strong)[^>]*>([\s\S]*?)<\/\1>|<a [^>]*href="(https?:\/\/dflinks\.[a-z]+\/archives\/\d+)"[^>]*>([\s\S]*?)<\/a>/gi;
            let m, head = '';
            while ((m = re.exec(html))) {
                if (m[1]) {
                    if (/<a /i.test(m[2]) && /dflinks/i.test(m[2])) {
                        // Paragraph holding buttons: scan its links with the current heading.
                        const inner = /<a [^>]*href="(https?:\/\/dflinks\.[a-z]+\/archives\/\d+)"[^>]*>([\s\S]*?)<\/a>/gi;
                        let n;
                        while ((n = inner.exec(m[2]))) if (head) sections.push({ head, url: n[1], label: dfDecode(n[2]) });
                        continue;
                    }
                    const text = dfDecode(m[2]);
                    if (/\b(480|720|1080|2160)p\b|\b4k\b/i.test(text)) head = text;
                    continue;
                }
                if (head) sections.push({ head, url: m[3], label: dfDecode(m[4]) });
            }
        });
        const fit = sections.filter(x => !(isTv && /Season\s*\d/i.test(x.head) && !dfSeasonFits(x.head, s)));
        // One link page per release: for series prefer the HubCloud button.
        const byHead = {};
        fit.forEach(x => {
            const cur = byHead[x.head];
            if (!cur || (/hub\s*cloud/i.test(x.label) && !/hub\s*cloud/i.test(cur.label))) byHead[x.head] = x;
        });
        const rank = q => ({ '2160p': 4, '1080p': 3, '720p': 2, '480p': 1 }[q] || 0);
        const picks = Object.keys(byHead).map(k => byHead[k])
            .sort((a, b) => rank(dfQuality(b.head)) - rank(dfQuality(a.head))).slice(0, 3);
        const out = [];
        await Promise.all(picks.map(async (pick) => {
            const page = await dfText(pick.url, DF_BASE + '/', 8000).catch(() => '');
            let hub = '';
            if (isTv) {
                const re = /href="(https:\/\/hubcloud\.[a-z]+\/(?:drive|video)\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
                let m;
                while ((m = re.exec(page))) {
                    const n = (dfDecode(m[2]).match(/Episode\s*0*(\d+)/i) || [])[1];
                    if (n && Number(n) === e) { hub = m[1]; break; }
                }
            } else {
                hub = (page.match(/href="(https:\/\/hubcloud\.[a-z]+\/(?:drive|video)\/[^"]+)"/i) || [])[1] || '';
            }
            if (!hub) return;
            const res = await dfHubcloud(hub);
            if (!res || !res.links.length) return;
            // Episode guard: when the HubCloud file name carries SxxEyy it must be this episode.
            const se = res.fileName.match(/S0*(\d+)\s*\.?E0*(\d+)/i);
            if (isTv && se && (Number(se[1]) !== s || Number(se[2]) !== e)) return;
            const quality = dfQuality(res.fileName) || dfQuality(pick.head) || '720p';
            const links = res.links.slice(0, 4);
            const checks = await Promise.all(links.map(async (l) => {
                if (!l.google) return dfAlive(l.url);
                // Google's download host ignores HTTP Range: playable, but it cannot seek.
                l.url = await dfGoogle(l.url);
                return { ok: /^https:\/\/video-downloads\.googleusercontent\.com\//i.test(l.url), seekable: false, unchecked: true };
            }));
            links.forEach((l, i) => {
                if (!checks[i].ok) return;
                const hindi = /hindi/i.test(res.fileName + ' ' + pick.head);
                out.push({
                    name: 'DudeFilms ' + l.host + ' ' + quality,
                    title: (res.fileName || pick.head) + '\n' + [quality, res.size, l.host].filter(Boolean).join(' · '),
                    url: l.url,
                    quality,
                    type: /\.mp4$/i.test(res.fileName) ? 'mp4' : 'mkv',
                    headers: { 'User-Agent': DF_UA },
                    language: hindi ? 'hi' : 'und',
                    behaviorHints: { morrowCheck: checks[i].unchecked ? 'unknown' : 'ok', seekable: checks[i].seekable, filename: res.fileName || undefined }
                });
            });
        }));
        // Seekable links first.
        return out.sort((a, b) => (b.behaviorHints.seekable ? 1 : 0) - (a.behaviorHints.seekable ? 1 : 0));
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
