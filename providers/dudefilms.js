// DudeFilms 1.0.1 (2026-12) — dudefilms.tours: Hindi and dual-audio (Hindi + English/Telugu/Tamil)
// movies and web series, WEB-DL/BluRay 480p-1080p (some 4K).
// Flow: TMDB title -> WordPress REST search -> post sections per quality -> dflinks.cc archive
// page -> HubCloud file (per episode for series) -> HubCloud's link page -> pixeldrain / R2 / 10Gbps
// direct files. 10Gbps (Google) links play but ignore Range: marked seekable=false, listed last.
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
