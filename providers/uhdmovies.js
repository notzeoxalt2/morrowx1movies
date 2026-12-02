/**
 * uhdmovies - Built from src/uhdmovies/
 * Generated: 2026-06-01T21:56:44.612Z
 */
var __create = Object.create;
var __defProp = Object.defineProperty;
var __defProps = Object.defineProperties;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropDescs = Object.getOwnPropertyDescriptors;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getOwnPropSymbols = Object.getOwnPropertySymbols;
var __getProtoOf = Object.getPrototypeOf;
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
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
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

// src/uhdmovies/index.js
var import_cheerio_without_node_native2 = __toESM(require("cheerio-without-node-native"));

// src/uhdmovies/constants.js
var DOMAINS_URL = "https://raw.githubusercontent.com/phisher98/TVVVV/refs/heads/main/domains.json";
var FALLBACK_DOMAIN = "https://uhdmovies.ceo"; // 2026-12 (uhdmovies.pink no longer resolves)
var TMDB_API_KEY = "1865f43a0549ca50d341dd9ab8b29f49";
var TMDB_BASE_URL = "https://api.themoviedb.org/3";
var HEADERS = {
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
  "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8,application/signed-exchange;v=b3;q=0.7",
  "Accept-Language": "en-US,en;q=0.9",
  "Cache-Control": "max-age=0",
  "Connection": "keep-alive",
  "Upgrade-Insecure-Requests": "1"
};

// src/uhdmovies/utils.js
var import_cheerio_without_node_native = __toESM(require("cheerio-without-node-native"));
var cachedDomain = "";
function getMainUrl() {
  return __async(this, null, function* () {
    if (cachedDomain)
      return cachedDomain;
    try {
      const response = yield fetch(DOMAINS_URL, { headers: { "User-Agent": "Mozilla/5.0" } });
      const data = yield response.json();
      cachedDomain = data["UHDMovies"] || FALLBACK_DOMAIN;
      return cachedDomain;
    } catch (e) {
      return FALLBACK_DOMAIN;
    }
  });
}
function getBaseUrl(url) {
  try {
    const urlObj = new URL(url);
    return `${urlObj.protocol}//${urlObj.host}`;
  } catch (e) {
    return "";
  }
}
function fixUrl(url, domain) {
  if (!url)
    return "";
  if (url.startsWith("http"))
    return url;
  if (url.startsWith("//"))
    return `https:${url}`;
  if (url.startsWith("/"))
    return domain + url;
  return `${domain}/${url}`;
}
// SID gateway bypass (unblockedgames / thenaukriadda / similar). Two known layouts:
//  old: form#landing (_wp_http) -> form#landing (_wp_http2) -> script "?go=<k>" + cookie k=_wp_http2 -> meta refresh
//  new (2026-12): form#lp-land (_lp_http) -> form#lp-s1-form (_lp_http2/_lp_token/_lp_chain/_lp_hop_index)
//       -> page with sc("lp-<id>", "<value>") cookie + "?lp_go=lp-<id>" -> location.replace(<driveseed url>)
// The countdown timers on these pages are client-side only.
function bypassHrefli(url) {
  return __async(this, null, function* () {
    const cookies = {};
    const cookieHeader = () => Object.keys(cookies).map((k) => `${k}=${cookies[k]}`).join("; ");
    const keepCookies = (res) => {
      const raw = res && res.headers && res.headers.get && res.headers.get("set-cookie");
      if (!raw) return;
      String(raw).split(/,(?=\s*[^;,=\s]+=)/).forEach((part) => {
        const kv = part.split(";")[0];
        const i = kv.indexOf("=");
        if (i > 0) cookies[kv.slice(0, i).trim()] = kv.slice(i + 1).trim();
      });
    };
    const request = (target, opts = {}) => __async(this, null, function* () {
      const headers = __spreadValues(__spreadValues({}, HEADERS), opts.headers || {});
      const jar = cookieHeader();
      if (jar) headers.Cookie = jar;
      const res = yield fetch(target, __spreadProps(__spreadValues({}, opts), { headers }));
      keepCookies(res);
      return { res, html: yield res.text() };
    });
    try {
      let current = url;
      let { html } = yield request(current);
      let lastForm = {};
      let driveUrl = "";
      for (let hop = 0; hop < 8 && !driveUrl; hop++) {
        const $ = import_cheerio_without_node_native.default.load(html);
        const form = $("form#landing, form[id^='lp-']").filter((_, el) => /post/i.test($(el).attr("method") || "")).first();
        if (form.length && form.find("input[type='hidden']").length) {
          const data = {};
          form.find("input").each((_, el) => {
            const name = $(el).attr("name");
            if (name) data[name] = $(el).attr("value") || "";
          });
          lastForm = data;
          const action = new URL(form.attr("action") || current, current).toString();
          ({ html } = yield request(action, {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded", Referer: current },
            body: new URLSearchParams(data).toString()
          }));
          current = action;
          continue;
        }
        const lpGo = html.match(/[?&]lp_go=([A-Za-z0-9_-]+)/);
        if (lpGo) {
          const sc = html.match(/sc\("([^"]+)","([^"]+)"/);
          if (sc) cookies[sc[1]] = sc[2].replace(/\\\//g, "/");
          const goPage = yield request(new URL("/?lp_go=" + lpGo[1], current).toString(), { headers: { Referer: current } });
          const target = goPage.html.match(/location\.replace\("([^"]+)"\)/) || goPage.html.match(/http-equiv="refresh"[^>]*url=([^"'>\s]+)/i);
          driveUrl = target ? target[1].replace(/\\\//g, "/") : "";
          break;
        }
        const go = html.match(/\?go=([^"'&\s]+)/);
        if (go) {
          cookies[go[1]] = lastForm["_wp_http2"] || "";
          const goPage = yield request(`${getBaseUrl(current)}?go=${go[1]}`, { headers: { Referer: current } });
          const target = goPage.html.match(/http-equiv="refresh"[^>]*url=([^"'>\s]+)/i) || goPage.html.match(/location\.replace\("([^"]+)"\)/);
          driveUrl = target ? target[1].replace(/\\\//g, "/") : "";
          break;
        }
        break;
      }
      if (!driveUrl) return null;
      const res5 = yield fetch(driveUrl, { headers: HEADERS });
      const html5 = yield res5.text();
      const pathMatch = html5.match(/replace\("([^"]+)"\)/);
      if (!pathMatch || pathMatch[1] === "/404") return null;
      return fixUrl(pathMatch[1], getBaseUrl(driveUrl));
    } catch (e) {
      return null;
    }
  });
}
function fetchTmdbDetails(tmdbId, mediaType) {
  return __async(this, null, function* () {
    var _a;
    try {
      const url = `${TMDB_BASE_URL}/${mediaType}/${tmdbId}?api_key=${TMDB_API_KEY}&append_to_response=external_ids`;
      const res = yield fetch(url, {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
          "Accept": "application/json"
        }
      });
      const data = yield res.json();
      return {
        title: mediaType === "movie" ? data.title || data.original_title : data.name || data.original_name,
        year: (data.release_date || data.first_air_date || "").substring(0, 4),
        imdbId: (_a = data.external_ids) == null ? void 0 : _a.imdb_id
      };
    } catch (e) {
      return null;
    }
  });
}
function getIndexQuality(str) {
  if (!str)
    return "Unknown";
  const match = str.match(/(\d{3,4})[pP]/);
  if (match)
    return match[1] + "p";
  if (str.toUpperCase().includes("4K") || str.toUpperCase().includes("UHD"))
    return "2160p";
  return "Unknown";
}
function extractVideoSeed(finallink) {
  return __async(this, null, function* () {
    try {
      const urlObj = new URL(finallink);
      const host = urlObj.host || "video-seed.xyz";
      const token = finallink.split("?url=")[1];
      if (!token)
        return null;
      const res = yield fetch(`https://${host}/api`, {
        method: "POST",
        headers: __spreadProps(__spreadValues({}, HEADERS), {
          "Content-Type": "application/x-www-form-urlencoded",
          "x-token": host,
          "Referer": finallink
        }),
        body: `keys=${encodeURIComponent(token)}`
      });
      const text = yield res.text();
      const urlMatch = text.match(/url":"([^"]+)"/);
      return urlMatch ? urlMatch[1].replace(/\\\//g, "/") : null;
    } catch (e) {
      return null;
    }
  });
}
function extractDriveseedPage(url) {
  return __async(this, null, function* () {
    const streams = [];
    try {
      let pageUrl = url;
      if (url.includes("r?key=")) {
        const res2 = yield fetch(url, { headers: HEADERS });
        const html2 = yield res2.text();
        const redirectMatch = html2.match(/replace\("([^"]+)"\)/);
        if (redirectMatch) {
          pageUrl = getBaseUrl(url) + redirectMatch[1];
        }
      }
      const res = yield fetch(pageUrl, { headers: HEADERS });
      const html = yield res.text();
      const $ = import_cheerio_without_node_native.default.load(html);
      const baseDomain = getBaseUrl(pageUrl);
      const qualityText = $("li.list-group-item").first().text() || "";
      const size = $("li:nth-child(3)").text().replace("Size : ", "").trim();
      const quality = getIndexQuality(qualityText);
      const elements = $("div.text-center > a").get();
      const absolute = (href) => { try { return new URL(href, pageUrl).toString(); } catch (e) { return ""; } };
      const fromUrlParam = (value) => {
        const raw = String(value || "").split(/[?&]url=/)[1];
        if (!raw) return "";
        let decoded = raw;
        try { decoded = decodeURIComponent(raw); } catch (e) {}
        return /^https?:\/\//i.test(decoded) ? decoded : "";
      };
      const found = yield Promise.all(elements.map((el) => __async(this, null, function* () {
        const text = $(el).text().toLowerCase();
        const href = absolute($(el).attr("href"));
        if (!href) return null;
        try {
          if (text.includes("instant download")) {
            // The instant link either serves the file itself (worker URL "...::hash"), or
            // redirects to video-seed (?url=<googleusercontent>, signed copy via its API).
            const instantRes = yield fetch(href, { headers: __spreadProps(__spreadValues({}, HEADERS), { Range: "bytes=0-1" }), redirect: "follow", timeoutMs: 8000 });
            const finalUrl = String((instantRes && instantRes.url) || href);
            const candidates = [];
            if (/video-seed/i.test(finalUrl)) {
              const signed = yield extractVideoSeed(finalUrl);
              if (signed) candidates.push(signed);
              const raw = fromUrlParam(finalUrl);
              if (raw) candidates.push(raw);
            } else {
              const ct = String((instantRes && instantRes.headers && instantRes.headers.get && instantRes.headers.get("content-type")) || "");
              if (!/text\/html/i.test(ct)) candidates.push(finalUrl);
            }
            return candidates.map((u) => ({ name: "Driveseed Instant", url: u, quality, size }));
          }
          if (text.includes("resume cloud")) {
            const cloudRes = yield fetch(href, { headers: HEADERS });
            const cloudHtml = yield cloudRes.text();
            const link = absolute(import_cheerio_without_node_native.default.load(cloudHtml)("a.btn-success").first().attr("href") || "");
            return link ? { name: "Driveseed Cloud", url: link, quality, size } : null;
          }
          if (text.includes("cloud download")) {
            return { name: "Driveseed Cloud", url: href, quality, size };
          }
        } catch (e) {}
        return null;
      })));
      // Keep only links that answer like a file (not an error/HTML page).
      const checked = yield Promise.all([].concat(...found.filter(Boolean)).map((stream) => __async(this, null, function* () {
        try {
          const res = yield Promise.race([
            fetch(stream.url, { headers: { "User-Agent": HEADERS["User-Agent"], Range: "bytes=0-1" }, timeoutMs: 6000 }),
            new Promise((resolve) => setTimeout(() => resolve(null), 6500))
          ]);
          if (!res || !res.status) return stream;
          const type = String((res.headers && res.headers.get && res.headers.get("content-type")) || "");
          return res.status < 400 && !/text\/html/i.test(type) ? stream : null;
        } catch (e) {
          return stream;
        }
      })));
      checked.filter(Boolean).forEach((stream) => streams.push(stream));
    } catch (e) {
    }
    return streams;
  });
}

// src/uhdmovies/index.js
function getStreams(tmdbId, mediaType, seasonNum = 1, episodeNum = 1) {
  return __async(this, null, function* () {
    console.log(`[UHDMovies] Querying streams for TMDB: ${tmdbId}, Type: ${mediaType}`);
    const details = yield fetchTmdbDetails(tmdbId, mediaType);
    if (!details)
      return [];
    const mainUrl = yield getMainUrl();
    const query = details.title;
    const searchUrl = `${mainUrl}/?s=${encodeURIComponent(query)}`;
    try {
      const searchRes = yield fetch(searchUrl, { headers: __spreadProps(__spreadValues({}, HEADERS), { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36" }) });
      const searchHtml = yield searchRes.text();
      const $search = import_cheerio_without_node_native2.default.load(searchHtml);
      let targetUrl = "";
      $search("article.gridlove-post, article.latestPost").each((i, el) => {
        const title = $search(el).find("h1.sanket, h2.title a").text() || $search(el).find("a").attr("title") || "";
        const href = $search(el).find("div.entry-image > a, h2.title a, a").first().attr("href");
        if (href && (title.toLowerCase().includes(details.title.toLowerCase()) || details.imdbId && title.includes(details.imdbId))) {
          targetUrl = href;
          return false;
        }
      });
      if (!targetUrl) {
        console.log("[UHDMovies] No search result found");
        return [];
      }
      const pageRes = yield fetch(targetUrl, { headers: __spreadProps(__spreadValues({}, HEADERS), { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36" }) });
      const pageHtml = yield pageRes.text();
      const $ = import_cheerio_without_node_native2.default.load(pageHtml);
      const allStreams = [];
      if (mediaType === "movie") {
        const iframeRegex = /\[.*\]/;
        $("div.entry-content > p, div.entry-content > div").each((i, el) => {
          const text = $(el).text();
          if (iframeRegex.test(text)) {
            const quality = getIndexQuality(text);
            const nextHref = $(el).next().find("a.maxbutton-1, a.maxbutton").attr("href") || $(el).find("a.maxbutton-1, a.maxbutton").attr("href");
            if (nextHref) {
              allStreams.push({ url: nextHref, quality });
            }
          }
        });
      } else {
        const episodesMap = {};
        let currentSeason = seasonNum;
        $("pre, p, a, h3").each((i, el) => {
          const text = $(el).text().trim();
          const seasonMatch = text.match(/(?:season\s*|S)(\d+)/i);
          if (seasonMatch && text.length < 20) {
            currentSeason = parseInt(seasonMatch[1]);
          }
          if (($(el).is("a") || $(el).find("a").length > 0) && text.toLowerCase().includes("episode")) {
            if (text.toLowerCase().includes("zip"))
              return;
            const epMatch = text.match(/Episode\s*(\d+)/i);
            if (epMatch) {
              const realEp = parseInt(epMatch[1]);
              const epUrl = $(el).is("a") ? $(el).attr("href") : $(el).find("a").attr("href");
              if (epUrl) {
                const key = `${currentSeason}-${realEp}`;
                if (!episodesMap[key])
                  episodesMap[key] = [];
                episodesMap[key].push(epUrl);
              }
            }
          }
        });
        const targetKey = `${seasonNum}-${episodeNum}`;
        const urls = episodesMap[targetKey] || [];
        urls.forEach((url) => {
          allStreams.push({ url, quality: "Unknown" });
        });
      }
      // Resolve every link in parallel. The SID gateway moved off "unblockedgames"
      // (now e.g. thenaukriadda.in/?sid=...), so bypass any ?sid= link, and never list
      // an unresolved gateway/landing page as a stream.
      const resolved = yield Promise.all(allStreams.map((item) => __async(this, null, function* () {
        try {
          let finalLink = item.url;
          if (/unblockedgames|[?&]sid=/i.test(finalLink)) {
            finalLink = yield bypassHrefli(finalLink);
          }
          if (!finalLink) return [];
          if (finalLink.includes("driveseed") || finalLink.includes("driveleech")) {
            const streams = yield extractDriveseedPage(finalLink);
            return streams.map((s) => __spreadProps(__spreadValues({}, s), {
              name: "UHDMovies [Driveseed]",
              title: `UHDMovies - ${s.quality} ${s.size ? `[${s.size}]` : ""}`,
              quality: s.quality || item.quality,
              provider: "uhdmovies"
            }));
          }
          if (finalLink.includes("video-seed")) {
            const streamUrl = yield extractVideoSeed(finalLink);
            return streamUrl ? [{
              name: "UHDMovies [VideoSeed]",
              title: `UHDMovies - ${item.quality}`,
              url: streamUrl,
              quality: item.quality,
              provider: "uhdmovies"
            }] : [];
          }
          if (/\.(mkv|mp4|m3u8)(\?|$)/i.test(finalLink)) {
            return [{ name: "UHDMovies", title: `UHDMovies - ${item.quality}`, url: finalLink, quality: item.quality, provider: "uhdmovies" }];
          }
          console.log("[UHDMovies] Unresolved link skipped: " + String(finalLink).slice(0, 80));
          return [];
        } catch (e) {
          return [];
        }
      })));
      const finalResults = [].concat(...resolved);
      return finalResults;
    } catch (e) {
      console.error("[UHDMovies] Error:", e.message);
      return [];
    }
  });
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
