/**
 * netmirror - Built from src/netmirror/
 * Generated: 2026-06-06T08:44:04.688Z
 */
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

var __defProp = Object.defineProperty;
var __defProps = Object.defineProperties;
var __getOwnPropDescs = Object.getOwnPropertyDescriptors;
var __getOwnPropSymbols = Object.getOwnPropertySymbols;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __propIsEnum = Object.prototype.propertyIsEnumerable;
var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __spreadValues = (a, b) => {
  for (var prop in b || (b = {}))
    if (__hasOwnProp.call(b, prop))
      __defNormalProp(a, prop, b[prop]);
  if (__getOwnPropSymbols)
    for (var prop of __getOwnPropSymbols(b)) {
      if (__propIsEnum.call(b, prop))
        __defNormalProp(a, prop, b[prop]);
    }
  return a;
};
var __spreadProps = (a, b) => __defProps(a, __getOwnPropDescs(b));
var __async = (__this, __arguments, generator) => {
  return new Promise((resolve, reject) => {
    var fulfilled = (value) => {
      try {
        step(generator.next(value));
      } catch (e) {
        reject(e);
      }
    };
    var rejected = (value) => {
      try {
        step(generator.throw(value));
      } catch (e) {
        reject(e);
      }
    };
    var step = (x) => x.done ? resolve(x.value) : Promise.resolve(x.value).then(fulfilled, rejected);
    step((generator = generator.apply(__this, __arguments)).next());
  });
};

// src/netmirror/constants.js
var TMDB_API_KEY = "1865f43a0549ca50d341dd9ab8b29f49";
var PLATFORM_MAP = {
  netflix: {
    ott: "nf",
    search: "/mobile/search.php",
    post: "/mobile/post.php",
    episodes: "/mobile/episodes.php",
    playlist: "/mobile/playlist.php",
    img: "poster/v",
    epImg: "epimg/150"
  },
  primevideo: {
    ott: "pv",
    search: "/mobile/pv/search.php",
    post: "/mobile/pv/post.php",
    episodes: "/mobile/pv/episodes.php",
    playlist: "/mobile/pv/playlist.php",
    img: "pv/v",
    epImg: "pvepimg"
  },
  hotstar: {
    ott: "hs",
    search: "/mobile/hs/search.php",
    post: "/mobile/hs/post.php",
    episodes: "/mobile/hs/episodes.php",
    playlist: "/mobile/hs/playlist.php",
    img: "hs/v",
    epImg: "hsepimg"
  },
  disney: {
    ott: "hs",
    search: "/mobile/hs/search.php",
    post: "/mobile/hs/post.php",
    episodes: "/mobile/hs/episodes.php",
    playlist: "/mobile/hs/playlist.php",
    img: "hs/v",
    epImg: "hsepimg"
  }
};
var NEW_TV_BASE_HEADERS = {
  "Cache-Control": "no-cache, no-store, must-revalidate",
  "Pragma": "no-cache",
  "Expires": "0",
  "X-Requested-With": "NetmirrorNewTV v1.0",
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:136.0) Gecko/20100101 Firefox/136.0 /OS.GatuNewTV v1.0",
  "Accept": "application/json, text/plain, */*"
};
var NEW_TV_DOMAINS = [
  "aHR0cHM6Ly9tb2JpbGVkZXRlY3QuYXBw",
  "aHR0cHM6Ly9tb2JpbGVkZXRlY3RzLmNvbQ==",
  "aHR0cHM6Ly9tb2JpZGV0ZWN0LmFydA==",
  "aHR0cHM6Ly9tb2JpZGV0ZWN0LmNj",
  "aHR0cHM6Ly9tb2JpZGV0ZWN0LmNsaWNr",
  "aHR0cHM6Ly9tb2JpZGV0ZWN0Lmluaw==",
  "aHR0cHM6Ly9tb2JpZGV0ZWN0LmxpdmU=",
  "aHR0cHM6Ly9tb2JpZGV0ZWN0LnBybw==",
  "aHR0cHM6Ly9tb2JpZGV0ZWN0LnNob3A=",
  "aHR0cHM6Ly9tb2JpZGV0ZWN0LnNpdGU=",
  "aHR0cHM6Ly9tb2JpZGV0ZWN0LnNwYWNl",
  "aHR0cHM6Ly9tb2JpZGV0ZWN0LnN0b3Jl",
  "aHR0cHM6Ly9tb2JpZGV0ZWN0LnZpcA==",
  "aHR0cHM6Ly9tb2JpZGV0ZWN0Lndpa2k=",
  "aHR0cHM6Ly9tb2JpZGV0ZWN0Lnh5eg==",
  "aHR0cHM6Ly9tb2JpZGV0ZWN0cy5hcnQ=",
  "aHR0cHM6Ly9tb2JpZGV0ZWN0cy5jYw==",
  "aHR0cHM6Ly9tb2JpZGV0ZWN0cy5pbmZv",
  "aHR0cHM6Ly9tb2JpZGV0ZWN0cy5pbms=",
  "aHR0cHM6Ly9tb2JpZGV0ZWN0cy5saXZl",
  "aHR0cHM6Ly9tb2JpZGV0ZWN0cy5wcm8=",
  "aHR0cHM6Ly9tb2JpZGV0ZWN0cy5zdG9yZQ==",
  "aHR0cHM6Ly9tb2JpZGV0ZWN0cy50b3A=",
  "aHR0cHM6Ly9tb2JpZGV0ZWN0cy54eXo="
];

// src/netmirror/utils.js
var resolvedApiUrl = "";
function safeAtob(encoded) {
  if (typeof atob === "function") {
    return atob(encoded);
  }
  return Buffer.from(encoded, "base64").toString("binary");
}
function resolveApiUrl() {
  return __async(this, null, function* () {
    if (resolvedApiUrl)
      return resolvedApiUrl;
    for (const encoded of NEW_TV_DOMAINS) {
      const base = safeAtob(encoded).replace(/\/$/, "");
      try {
        const response = yield fetch(`${base}/checknewtv.php`, {
          headers: __spreadProps(__spreadValues({}, NEW_TV_BASE_HEADERS), { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36" })
        });
        const data = yield response.json();
        const tokenHash = data.token_hash;
        if (tokenHash) {
          resolvedApiUrl = safeAtob(tokenHash).replace(/\/$/, "");
          return resolvedApiUrl;
        }
      } catch (error) {
      }
    }
    throw new Error("Failed to resolve NewTV API base URL");
  });
}
// Optional NewTV "Usertoken": the user unlocks their own NetMirror TV app with its OTP and
// pastes the resulting token into this provider's settings. Never fetched or stored here.
function netMirrorTvUsertoken() {
  const settings = (typeof globalThis !== "undefined" && globalThis.SCRAPER_SETTINGS) || {};
  return String(settings.usertoken || settings.tvUsertoken || "").trim();
}
function buildNewTvHeaders(ott, extra = {}) {
  const headers = __spreadValues(__spreadProps(__spreadValues({}, NEW_TV_BASE_HEADERS), {
    "Ott": ott
  }), extra);
  const usertoken = netMirrorTvUsertoken();
  if (usertoken) headers.Usertoken = usertoken;
  return headers;
}

// src/netmirror/index.js
function normalizeNetMirrorTitle(value) {
  return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}
function parseNetMirrorYear(value) {
  if (typeof value === "number" && Number.isInteger(value) && value >= 1800 && value <= 2200)
    return value;
  const match = String(value == null ? "" : value).match(/\b(18|19|20|21)\d{2}\b/);
  return match ? parseInt(match[0], 10) : null;
}
function getNetMirrorResultYear(item) {
  for (const value of [item.year, item.release_year, item.releaseYear, item.release_date, item.releaseDate, item.first_air_date, item.firstAirDate, item.date]) {
    const year = parseNetMirrorYear(value);
    if (year !== null)
      return year;
  }
  return null;
}
function selectNetMirrorSearchResult(searchResults, expectedTitles, expectedYear) {
  const exactTitles = new Set((Array.isArray(expectedTitles) ? expectedTitles : [expectedTitles]).map(normalizeNetMirrorTitle).filter(Boolean));
  if (!Array.isArray(searchResults) || exactTitles.size === 0)
    return null;
  const matchesWith = (norm) => searchResults.filter((item) => {
    if (!item || item.id == null || item.id === "")
      return false;
    return [item.t, item.title, item.name, item.original_name, item.original_title]
      .some((candidate) => exactTitles.has(norm(candidate)));
  });
  let exact = matchesWith(normalizeNetMirrorTitle);
  // Netflix lists some films only as an edition ("Jawan: Extended Cut"); accept that when the
  // plain title is missing. Language cuts ("Jawan: Tamil Extended Cut") stay excluded.
  if (exact.length === 0)
    exact = matchesWith((candidate) => normalizeNetMirrorTitle(String(candidate || "").replace(/\s*[:\-–(]\s*(?:extended|director'?s|theatrical|uncut|unrated)\s+(?:cut|version|edition)\)?\s*$/i, "")));
  if (exact.length === 0)
    return null;

  const requestedYear = parseNetMirrorYear(expectedYear);
  if (requestedYear === null)
    return exact.length === 1 ? exact[0] : null;

  const yearMatches = exact.filter((item) => getNetMirrorResultYear(item) === requestedYear);
  if (yearMatches.length === 1)
    return yearMatches[0];
  if (yearMatches.length > 1)
    return null;

  // Some NetMirror catalogs omit dates. A lone exact title is still usable,
  // but never choose arbitrarily when the catalog exposes multiple same-name shows.
  return exact.length === 1 && getNetMirrorResultYear(exact[0]) === null ? exact[0] : null;
}
function parseNetMirrorNumber(value) {
  const match = String(value == null ? "" : value).match(/\d+/);
  return match ? parseInt(match[0], 10) : null;
}
// Total length (minutes) of an HLS stream: master -> first variant -> sum of #EXTINF.
// Any failure counts as 0 so the stream is dropped rather than shown.
function netMirrorPlaylistMinutes(stream) {
  return __async(this, null, function* () {
    try {
      const headers = stream.headers || {};
      const res = yield fetch(stream.url, { headers, timeoutMs: 8000 });
      if (!res || res.status === 429 || res.status >= 400) return 0;
      let text = yield res.text();
      if (/too many requests|stop abuse/i.test(text)) return 0;
      const base = res.url || stream.url;
      if (/#EXT-X-STREAM-INF/i.test(text)) {
        const lines = text.split(/\r?\n/);
        const idx = lines.findIndex((l) => /^#EXT-X-STREAM-INF/i.test(l));
        const variant = idx >= 0 ? (lines.slice(idx + 1).find((l) => l.trim() && !l.startsWith("#")) || "").trim() : "";
        if (!variant) return 0;
        const vres = yield fetch(new URL(variant, base).toString(), { headers, timeoutMs: 8000 });
        if (!vres || vres.status >= 400) return 0;
        text = yield vres.text();
      }
      let seconds = 0;
      text.replace(/#EXTINF:\s*([\d.]+)/g, (_, d) => { seconds += Number(d) || 0; return _; });
      return seconds / 60;
    } catch (e) {
      return 0;
    }
  });
}
function netMirrorRateLimited() {
  const e = new Error("NetMirror rate limited");
  e.netMirrorRateLimited = true;
  return e;
}
function netMirrorJson(resp) {
  return __async(this, null, function* () {
    const text = yield resp.text();
    if (resp.status === 429 || /too many requests|stop abuse/i.test(text)) throw netMirrorRateLimited();
    return JSON.parse(text);
  });
}
function getStreams(tmdbId, mediaType, season, episode) {
  return __async(this, null, function* () {
    try {
      const tmdbType = mediaType === "tv" ? "tv" : "movie";
      const tmdbResp = yield fetch(`https://api.themoviedb.org/3/${tmdbType}/${tmdbId}?api_key=${TMDB_API_KEY}`, {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36",
          "Accept": "application/json"
        }
      });
      const tmdbData = yield tmdbResp.json();
      const title = mediaType === "tv" ? tmdbData.name : tmdbData.title;
      if (!title)
        throw new Error("Could not fetch title from TMDB");
      const alternateTitle = mediaType === "tv" ? tmdbData.original_name : tmdbData.original_title;
      const expectedYear = parseNetMirrorYear(mediaType === "tv" ? tmdbData.first_air_date : tmdbData.release_date);
      const expectedTitles = [title, alternateTitle];
      // Expected length: guest previews run 10 min and the rate-limit placeholder
      // ("Too Many Requests ... STOP Abuse", VEED watermark) is a short clip; neither is the title.
      const runtime = Number(mediaType === "tv"
        ? ((tmdbData.episode_run_time || [])[0] || (tmdbData.last_episode_to_air && tmdbData.last_episode_to_air.runtime) || 0)
        : tmdbData.runtime) || 0;
      const minMinutes = mediaType === "tv" ? Math.max(8, runtime * 0.6) : Math.max(30, runtime * 0.6);
      const platforms = ["netflix", "primevideo", "hotstar", "disney"];
      for (const platformKey of platforms) {
        try {
          const streams = yield fetchFromPlatform(platformKey, title, expectedTitles, expectedYear, mediaType, season, episode);
          if (streams && streams.length > 0) {
            const minutes = yield Promise.all(streams.map((s) => netMirrorPlaylistMinutes(s)));
            const full = streams.filter((s, i) => minutes[i] >= minMinutes);
            if (full.length < streams.length) {
              console.log(`[NetMirror] Dropped ${streams.length - full.length} short stream(s) (${minutes.map((m) => m.toFixed(1)).join(", ")} min; need >= ${minMinutes.toFixed(0)})`);
            }
            // A short result means preview/placeholder for this account state; other
            // platforms return the same, so stop here instead of adding more requests.
            return full;
          }
        } catch (e) {
          if (e && e.netMirrorRateLimited) {
            console.log("[NetMirror] Rate limited; not trying further platforms");
            return [];
          }
        }
      }
      return [];
    } catch (error) {
      return [];
    }
  });
}
function fetchFromPlatform(platformKey, title, expectedTitles, expectedYear, mediaType, season, episode) {
  return __async(this, null, function* () {
    const platform = PLATFORM_MAP[platformKey];
    const apiBase = yield resolveApiUrl();
    const searchUrl = `${apiBase}/newtv/search.php?s=${encodeURIComponent(title)}`;
    const searchResp = yield fetch(searchUrl, {
      headers: buildNewTvHeaders(platform.ott)
    });
    const searchData = yield netMirrorJson(searchResp);
    if (!searchData.searchResult || searchData.searchResult.length === 0)
      return null;
    const result = selectNetMirrorSearchResult(searchData.searchResult, expectedTitles, expectedYear);
    if (!result || !result.id)
      return null;
    const contentId = result.id;
    const postUrl = `${apiBase}/newtv/post.php?id=${contentId}`;
    const postResp = yield fetch(postUrl, {
      headers: buildNewTvHeaders(platform.ott, { Lastep: "", Usertoken: "" })
    });
    const postData = yield netMirrorJson(postResp);
    let targetId = contentId;
    if (mediaType === "tv") {
      const episodes = yield getAllEpisodes(contentId, postData, platform, apiBase, season, episode);
      const targetEp = episodes.find((ep) => ep && ep.s === season && ep.ep === episode);
      if (targetEp) {
        targetId = targetEp.id;
      } else {
        return null;
      }
    } else {
      const isSeries = postData.type === "t" || postData.episodes && postData.episodes.filter((e) => e !== null).length > 0;
      if (isSeries)
        return null;
      targetId = postData.main_id || contentId;
    }
    // With the user's own NetMirror login (provider setting), Netflix titles play in full
    // through the website flow; without it the API only serves 10-minute previews.
    if (platform.ott === "nf" && netMirrorAccount()) {
      const accountStreams = yield netMirrorAccountStreams(targetId, title, mediaType, season, episode);
      if (accountStreams && accountStreams.length) return accountStreams;
    }
    const playerUrl = `${apiBase}/newtv/player.php?id=${targetId}`;
    const playerResp = yield fetch(playerUrl, {
      headers: buildNewTvHeaders(platform.ott, { "Usertoken": "" })
    });
    const response = yield netMirrorJson(playerResp);
    const streamUrl = String(response.video_link || "");
    if (/too.?many|abuse|rate.?limit/i.test(streamUrl + " " + String(response.title || "") + " " + String(response.error || ""))) throw netMirrorRateLimited();
    const playerStatus = String(response.status || "").toLowerCase();
    const responseTitle = normalizeNetMirrorTitle(response.title);
    const expectedTitle = normalizeNetMirrorTitle(title);
    const episodeLabel = String(response.ep || "");
    const episodeFirst = episodeLabel.match(/E\s*(\d+).*S\s*(\d+)/i);
    const seasonFirst = episodeLabel.match(/S\s*(\d+).*E\s*(\d+)/i);
    const reportedSeason = episodeFirst ? parseInt(episodeFirst[2], 10) : seasonFirst ? parseInt(seasonFirst[1], 10) : null;
    const reportedEpisode = episodeFirst ? parseInt(episodeFirst[1], 10) : seasonFirst ? parseInt(seasonFirst[2], 10) : null;
    // The player names the catalog entry, which can be an edition ("Jawan: Extended Cut").
    const titleMatches = !responseTitle || responseTitle === expectedTitle || responseTitle === normalizeNetMirrorTitle(result.t || result.title);
    const episodeMatches = mediaType !== "tv" || reportedSeason === null || reportedEpisode === null || (reportedSeason === season && reportedEpisode === episode);
    // "otp" (usertoken "none") is the guest response: a 10-minute preview playlist, not the title.
    if (playerStatus === "ok" && /^https?:\/\//i.test(streamUrl) && titleMatches && episodeMatches) {
      const streamTitle = mediaType === "tv" ? title + " S" + String(season).padStart(2, "0") + "E" + String(episode).padStart(2, "0") : title;
      const streamHeaders = {
        Referer: response.referer || apiBase,
        Origin: response.referer || apiBase,
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Safari/537.36",
        Accept: "application/vnd.apple.mpegurl, application/x-mpegURL, video/*, */*"
      };
      // The NewTV playlist lives on the API host; send the user's token there too.
      const usertoken = netMirrorTvUsertoken();
      if (usertoken && streamUrl.indexOf(apiBase) === 0) streamHeaders.Usertoken = usertoken;
      return [{
        name: "NetMirror (" + platformKey.charAt(0).toUpperCase() + platformKey.slice(1) + ")",
        title: streamTitle,
        url: streamUrl,
        quality: "Auto",
        headers: streamHeaders
      }];
    }
    return null;
  });
}
function getAllEpisodes(contentId, postData, platform, apiBase, targetSeason, targetEpisode) {
  return __async(this, null, function* () {
    const seasonRows = Array.isArray(postData.season) ? postData.season : [];
    const requestedSeasonIdx = seasonRows.findIndex((row) => parseNetMirrorNumber(row.s || row.name || row.title) === targetSeason);
    if (requestedSeasonIdx < 0 || !seasonRows[requestedSeasonIdx].id)
      return [];
    const selectedSeasonIdx = seasonRows.findIndex((row) => row.selected === true);
    const selectedSeasonId = seasonRows[requestedSeasonIdx].id;
    const episodes = [];
    const addEpisodes = (rows, fallbackSeason) => {
      (Array.isArray(rows) ? rows : []).filter(Boolean).forEach((ep) => {
        const epNum = parseNetMirrorNumber(ep.ep) || parseNetMirrorNumber(ep.epNum) || parseNetMirrorNumber(ep.episode_number);
        const sNum = parseNetMirrorNumber(ep.s) || parseNetMirrorNumber(ep.sNum) || parseNetMirrorNumber(ep.season_number) || fallbackSeason;
        if (ep.id && sNum === targetSeason && epNum !== null)
          episodes.push({ id: ep.id, s: sNum, ep: epNum });
      });
    };
    if (requestedSeasonIdx === selectedSeasonIdx) {
      addEpisodes(postData.episodes, targetSeason);
      if (postData.nextPageShow === 1 && !episodes.some((ep) => ep.ep === targetEpisode))
        episodes.push(...yield fetchEpisodesPage(contentId, selectedSeasonId, 2, targetSeason, platform, apiBase, targetEpisode));
    } else {
      episodes.push(...yield fetchEpisodesPage(contentId, selectedSeasonId, 1, targetSeason, platform, apiBase, targetEpisode));
    }
    return episodes;
  });
}
function fetchEpisodesPage(contentId, seasonId, page, seasonNumber, platform, apiBase, targetEpisode) {
  return __async(this, null, function* () {
    const episodes = [];
    let pg = page;
    while (true) {
      const url = `${apiBase}/newtv/episodes.php?id=${seasonId}&page=${pg}`;
      const resp = yield fetch(url, {
        headers: buildNewTvHeaders(platform.ott)
      });
      const data = yield resp.json();
      if (data.episodes) {
        data.episodes.filter((e) => e !== null).forEach((ep) => {
          const epNum = parseNetMirrorNumber(ep.ep) || parseNetMirrorNumber(ep.epNum) || parseNetMirrorNumber(ep.episode_number);
          const sNum = parseNetMirrorNumber(ep.s) || parseNetMirrorNumber(ep.sNum) || parseNetMirrorNumber(ep.season_number) || seasonNumber;
          episodes.push({
            id: ep.id,
            s: sNum,
            ep: epNum
          });
        });
      }
      if (targetEpisode !== undefined && episodes.some((ep) => ep.s === seasonNumber && ep.ep === targetEpisode))
        break;
      if (data.nextPageShow !== 1)
        break;
      pg++;
    }
    return episodes;
  });
}

// ---- NetMirror account (user-supplied login; never stored in this repository) ----
// The website and its player move between netNN.cc domains. Each list is tried in order
// and the first host that answers is kept for the session; redirects to a new netNN host
// are followed, so a moved site is picked up without a provider update.
// (net78.cc / net79.cc are a different "NetMirror" site backed by the MovieBox/aoneroom
// catalog, without play.php/playlist.php, so they are not usable here.)
// net77.cc currently redirects to net11.cc; net52.cc/home redirects there too (2026-12).
var NETMIRROR_WEB_CANDIDATES = ["https://net11.cc", "https://net77.cc", "https://net52.cc"];
var NETMIRROR_PLAYER_CANDIDATES = ["https://net52.cc", "https://net11.cc"];
var NETMIRROR_WEB = "";
var NETMIRROR_PLAYER = "";
var netMirrorWebOverride = "";
var netMirrorPlayerOverride = "";
function netMirrorHostList(override, chosen, candidates) {
  const out = [];
  [override, chosen].concat(candidates).forEach((h) => {
    const v = String(h || "").replace(/\/$/, "");
    if (v && out.indexOf(v) < 0) out.push(v);
  });
  return out;
}
function netMirrorRedirectHost(res) {
  if (!res || res.status < 300 || res.status >= 400) return "";
  const loc = res.headers && res.headers.get ? res.headers.get("location") : "";
  if (!loc) return "";
  try {
    const u = new URL(loc);
    return /^net\w*\.\w+$/i.test(u.hostname) ? `${u.protocol}//${u.hostname}` : "";
  } catch (e) {
    return "";
  }
}
var NETMIRROR_WEB_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
// Accepts {userToken, tHashP}, a "name=value; name=value" cookie string, or the browser
// cookie-export JSON array, in the "cookies" setting.
function netMirrorAccount() {
  const settings = (typeof globalThis !== "undefined" && globalThis.SCRAPER_SETTINGS) || {};
  let userToken = settings.userToken || settings.user_token || "";
  let tHash = settings.tHashP || settings.t_hash_p || "";
  const raw = settings.cookies || settings.cookie || "";
  if (raw && (!userToken || !tHash)) {
    try {
      const list = typeof raw === "string" && raw.trim().startsWith("[") ? JSON.parse(raw) : Array.isArray(raw) ? raw : null;
      if (list) {
        list.forEach((c) => {
          if (c && c.name === "user_token") userToken = userToken || c.value;
          if (c && c.name === "t_hash_p") tHash = tHash || c.value;
        });
      } else {
        String(raw).split(/;\s*/).forEach((part) => {
          const i = part.indexOf("=");
          if (i <= 0) return;
          const k = part.slice(0, i).trim(), v = part.slice(i + 1).trim();
          if (k === "user_token") userToken = userToken || v;
          if (k === "t_hash_p") tHash = tHash || v;
        });
      }
    } catch (e) {}
  }
  netMirrorWebOverride = settings.webBase ? String(settings.webBase).replace(/\/$/, "") : "";
  netMirrorPlayerOverride = settings.playerBase ? String(settings.playerBase).replace(/\/$/, "") : "";
  return userToken && tHash ? { userToken: String(userToken).trim(), tHash: String(tHash).trim() } : null;
}
function netMirrorAccountStreams(targetId, title, mediaType, season, episode) {
  return __async(this, null, function* () {
    const account = netMirrorAccount();
    if (!account) return [];
    const cookie = `t_hash_p=${account.tHash}; user_token=${account.userToken}`;
    const base = { "User-Agent": NETMIRROR_WEB_UA, Cookie: cookie };
    try {
      // Website: first host whose play.php answers with an "h" token (follows netNN redirects).
      let h = "";
      const webQueue = netMirrorHostList(netMirrorWebOverride, NETMIRROR_WEB, NETMIRROR_WEB_CANDIDATES);
      for (let i = 0; i < webQueue.length && i < 8 && !h; i++) {
        const host = webQueue[i];
        let play;
        try {
          play = yield fetch(`${host}/play.php`, {
            method: "POST",
            redirect: "manual",
            headers: __spreadValues(__spreadValues({}, base), { "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8", "X-Requested-With": "XMLHttpRequest", Referer: `${host}/home` }),
            body: "id=" + encodeURIComponent(targetId),
            timeoutMs: 8000
          });
        } catch (e) {
          continue;
        }
        const moved = netMirrorRedirectHost(play);
        if (moved) {
          if (webQueue.indexOf(moved) < 0) webQueue.splice(i + 1, 0, moved);
          continue;
        }
        const playText = yield play.text();
        if (play.status === 429 || /too many requests|stop abuse/i.test(playText)) throw netMirrorRateLimited();
        let parsed = null;
        try { parsed = JSON.parse(playText); } catch (e) {}
        if (!parsed || typeof parsed.h !== "string") continue;
        NETMIRROR_WEB = host;
        h = parsed.h;
        if (!h || /in=unknown/i.test(h)) {
          console.log("[NetMirror] Account login not accepted (expired cookies?)");
          return [];
        }
      }
      if (!h) {
        console.log("[NetMirror] No NetMirror web mirror answered");
        return [];
      }
      // Player: first host that returns the player page with data-h.
      let page = "";
      const playerQueue = netMirrorHostList(netMirrorPlayerOverride, NETMIRROR_PLAYER, NETMIRROR_PLAYER_CANDIDATES);
      for (let i = 0; i < playerQueue.length && i < 6 && !page; i++) {
        const host = playerQueue[i];
        try {
          const frame = yield fetch(`${host}/play.php?id=${encodeURIComponent(targetId)}&${h}`, { headers: __spreadValues(__spreadValues({}, base), { Referer: `${NETMIRROR_WEB}/` }), timeoutMs: 8000 });
          const text = yield frame.text();
          if (/data-h="[^"]+"/.test(text)) {
            NETMIRROR_PLAYER = host;
            page = text;
          } else if (/err:\s*100\d/i.test(text)) {
            // The NetMirror player answered but refused this login; other hosts would too.
            NETMIRROR_PLAYER = host;
            console.log("[NetMirror] Player refused the login (expired cookies?)");
            break;
          }
        } catch (e) {}
      }
      const attr = (name) => (page.match(new RegExp(name + '="([^"]*)"')) || [])[1] || "";
      const dataH = attr("data-h"), dataTime = attr("data-time") || String(Math.floor(Date.now() / 1000));
      const dataTitle = attr("data-title") || title;
      if (!dataH) return [];
      const listRes = yield fetch(`${NETMIRROR_PLAYER}/playlist.php?id=${encodeURIComponent(targetId)}&t=${encodeURIComponent(dataTitle)}&tm=${dataTime}&h=${encodeURIComponent(dataH)}`, {
        headers: __spreadValues(__spreadValues({}, base), { Referer: `${NETMIRROR_PLAYER}/play.php?id=${targetId}` }),
        timeoutMs: 10000
      });
      const listText = yield listRes.text();
      if (listRes.status === 429 || /too many requests|stop abuse/i.test(listText)) throw netMirrorRateLimited();
      const list = JSON.parse(listText);
      const item = Array.isArray(list) ? list[0] : list;
      const sources = (item && item.sources) || [];
      const tracks = ((item && item.tracks) || []).filter((t) => t && t.file && /captions|subtitles/i.test(t.kind || "captions"));
      const headers = { Referer: `${NETMIRROR_PLAYER}/`, Origin: NETMIRROR_PLAYER, "User-Agent": NETMIRROR_WEB_UA };
      const subtitles = tracks.map((t) => ({ url: new URL(String(t.file).replace(/\\\//g, "/"), NETMIRROR_PLAYER + "/").toString(), language: t.language || t.label || "en", name: t.label || "Subtitle", headers }));
      const streamTitle = mediaType === "tv" ? title + " S" + String(season).padStart(2, "0") + "E" + String(episode).padStart(2, "0") : title;
      const out = sources
        .filter((src) => src && src.file && !/in=unknown/i.test(src.file))
        .slice(0, 1) // the first source is the full master playlist (all qualities + audio tracks)
        .map((src) => ({
          name: "NetMirror (Netflix · account)",
          title: streamTitle + " · " + (src.label || "Auto"),
          url: new URL(String(src.file).replace(/\\\//g, "/"), NETMIRROR_PLAYER + "/").toString(),
          quality: /full hd|1080/i.test(src.label || "") ? "1080p" : "Auto",
          headers,
          subtitles
        }));
      return out;
    } catch (e) {
      if (e && e.netMirrorRateLimited) throw e;
      console.log("[NetMirror] Account path failed: " + (e && e.message));
      return [];
    }
  });
}
function onSettings() {
  return [{
    type: "text",
    key: "cookies",
    label: "NetMirror login (paste your net11.cc cookies: t_hash_p and user_token, or the cookie-export JSON)",
    default: ""
  }, {
    type: "text",
    key: "usertoken",
    label: "NetMirror TV Usertoken (optional, from your own OTP unlock in the NetMirror TV app)",
    default: ""
  }];
}
module.exports = { getStreams, selectNetMirrorSearchResult, onSettings };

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
