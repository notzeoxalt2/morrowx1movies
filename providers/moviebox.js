/**
 * moviebox - Built from src/moviebox/
 * Generated: 2026-09-21T13:26:04.396Z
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

// src/moviebox/constants.js
var API_BASE = "https://api6.aoneroom.com";
var MOVIEBOX_STREAM_REFERER = "https://sportslive.wine";
var API_HOSTS = [
  "https://api6.aoneroom.com",
  "https://api7.aoneroom.com",
  "https://api5.aoneroom.com",
  "https://api4.aoneroom.com",
  "https://api4sg.aoneroom.com",
  "https://api3.aoneroom.com",
  "https://api6sg.aoneroom.com",
  "https://api.inmoviebox.com"
];
// Keep the last responding API mirror first. Requests remain signed for the
// selected host and the rest of the mirrors stay available as fallbacks.
var preferredApiHost = API_BASE;
var KEY_B64_DEFAULT = "NzZpUmwwN3MweFNOOWpxbUVXQXQ3OUVCSlp1bElRSXNWNjRGWnIyTw==";
var KEY_B64_ALT = "WHFuMm5uTzQxL0w5Mm8xaXVYaFNMSFRiWHZZNFo1Wlo2Mm04bVNMQQ==";
var TMDB_API_KEY = "1865f43a0549ca50d341dd9ab8b29f49";
var TMDB_BASE_URL = "https://api.themoviedb.org/3";
var BRAND_MODELS = {
  "Samsung": ["SM-S918B", "SM-A528B", "SM-M336B"],
  "Xiaomi": ["2201117TI", "M2012K11AI", "Redmi Note 11"],
  "OnePlus": ["LE2111", "CPH2449", "IN2023"],
  "Google": ["Pixel 6", "Pixel 7", "Pixel 8"],
  "Realme": ["RMX3085", "RMX3360", "RMX3551"]
};
var TOKEN_URL = "https://apig.inmoviebox.com/wefeed-mobile-bff/tab/ranking-list?tabId=0&categoryType=4516404531735022304&page=1&perPage=1";
var PACKAGE_INFO = {
  package_name: "com.community.oneroom",
  version_name: "4.0.03.0930.03",
  // 4.0.03's own code (50020132, from the APK) gets a reduced resource list: the
  // full-length MP4s disappear and only low DASH renditions remain (2026-12 probe).
  version_code: 50020119
};

// src/moviebox/utils.js
var import_crypto_js = __toESM(require("crypto-js"));
var SECRET_KEY_DEFAULT = import_crypto_js.default.enc.Base64.parse(
  import_crypto_js.default.enc.Base64.parse(KEY_B64_DEFAULT).toString(import_crypto_js.default.enc.Utf8)
);
var SECRET_KEY_ALT = import_crypto_js.default.enc.Base64.parse(
  import_crypto_js.default.enc.Base64.parse(KEY_B64_ALT).toString(import_crypto_js.default.enc.Utf8)
);
var deviceId = "";
var selectedBrand = "";
var selectedModel = "";
var selectedAndroid = "";
var selectedBuild = "";
var selectedTimezone = "";
var gaid = "";
var forwardedIp = "";
var bearerToken = null;
var pendingTokenPromise = null;
function decodeJwtExpiry(token) {
  try {
    const parts = token.split(".");
    if (parts.length < 2)
      return 0;
    let base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    while (base64.length % 4) {
      base64 += "=";
    }
    const parsed = import_crypto_js.default.enc.Base64.parse(base64).toString(import_crypto_js.default.enc.Utf8);
    const json = JSON.parse(parsed);
    return json.exp || 0;
  } catch (e) {
    return 0;
  }
}
function isTokenValid(token) {
  if (!token)
    return false;
  const exp = decodeJwtExpiry(token);
  return exp > Date.now() / 1e3 + 3600;
}
function getCachedToken() {
  if (isTokenValid(bearerToken)) return Promise.resolve(bearerToken);
  if (pendingTokenPromise) return pendingTokenPromise;
  pendingTokenPromise = fetchVisitorToken();
  return pendingTokenPromise.then((token) => {
    pendingTokenPromise = null;
    return token;
  }, (error) => {
    pendingTokenPromise = null;
    throw error;
  });
}
function fetchVisitorToken() {
  return __async(this, null, function* () {
    console.log("[MovieBox] Fetching a fresh visitor session...");
    // Match the current MovieBox-TUI client: visitor-login is the primary
    // session bootstrap. The old ranking-list x-user fallback can return a
    // token that still searches but only yields upgrade/notice resources.
    const login = yield movieBoxRequest("POST", `${API_BASE}/wefeed-mobile-bff/user-api/visitor-login`, "{}", {}, true);
    const loginPayload = login && login.data;
    const loginData = loginPayload && (loginPayload.data || loginPayload);
    const loginToken = loginData && (loginData.token || loginData.accessToken);
    if (loginToken && isTokenValid(loginToken)) {
      bearerToken = loginToken;
      return bearerToken;
    }
    console.log("[MovieBox] Visitor-login returned no usable token; trying legacy anonymous bootstrap...");
    const url = TOKEN_URL;
    const res = yield movieBoxRequest("GET", url, null, {}, true);
    if (res && res.headers) {
      const xUser = res.headers.get("x-user");
      if (xUser) {
        try {
          const xUserJson = JSON.parse(xUser);
          const token = xUserJson.token;
          if (token && isTokenValid(token)) {
            bearerToken = token;
            return token;
          }
        } catch (e) {
          console.error("[MovieBox] Failed to parse x-user header for token", e);
        }
      }
    }
    return bearerToken || "";
  });
}
function initializeSession() {
  if (!deviceId) {
    let chars = "0123456789abcdef";
    for (let i = 0; i < 32; i++) {
      deviceId += chars[Math.floor(Math.random() * 16)];
    }
    const devices = [
      ["9", "PQ3A.190605.03081104", "23078RKD5C", "Redmi"],
      ["10", "QP1A.191005.007.A3", "2201117TY", "Redmi"],
      ["11", "RP1A.200720.011", "2201117TG", "Redmi"],
      ["12", "S1B.220414.015", "22101316G", "Redmi"],
      ["13", "TQ2A.230405.003", "M2012K11AG", "Redmi"]
    ];
    const device = devices[Math.floor(Math.random() * devices.length)];
    selectedAndroid = device[0];
    selectedBuild = device[1];
    selectedModel = device[2];
    selectedBrand = device[3];
    selectedTimezone = ["Asia/Kolkata", "Asia/Shanghai", "Asia/Dubai", "Asia/Tokyo", "America/New_York", "Europe/London"][Math.floor(Math.random() * 6)];
    gaid = `${randomHex(8)}-${randomHex(4)}-${randomHex(4)}-${randomHex(4)}-${randomHex(12)}`;
    const prefixes = ["103.241", "49.36", "117.195", "106.198", "122.162", "157.32", "182.70", "103.58", "27.60", "59.90"];
    forwardedIp = `${prefixes[Math.floor(Math.random() * prefixes.length)]}.${1 + Math.floor(Math.random() * 253)}.${1 + Math.floor(Math.random() * 253)}`;
  }
}
function randomHex(length) {
  let value = "";
  const chars = "0123456789abcdef";
  for (let i = 0; i < length; i++) value += chars[Math.floor(Math.random() * chars.length)];
  return value;
}
function md5(input) {
  return import_crypto_js.default.MD5(input).toString(import_crypto_js.default.enc.Hex);
}
function hmacMd5(key, data) {
  return import_crypto_js.default.HmacMD5(data, key).toString(import_crypto_js.default.enc.Base64);
}
function generateXClientToken(timestamp) {
  const ts = (timestamp || Date.now()).toString();
  const reversed = ts.split("").reverse().join("");
  const hash = md5(reversed);
  return `${ts},${hash}`;
}
function generateXClientBuild(timestamp) {
  const ts = Number(timestamp || Date.now());
  const randomPart = Math.floor(Math.random() * 1e3);
  const stamp = `${Math.floor(ts / 1e3)}${String(ts % 1e3).padStart(3, "0")}000${randomPart}`;
  const cert = "03d4b741632d136bc23e2de4c6adcdb7712f1980b619c183221801730bbd0410";
  return `${stamp}.${md5(`${cert}oneroom${stamp}`)}`;
}
function buildCanonicalString(method, accept, contentType, url, body, timestamp) {
  let path = "";
  let query = "";
  try {
    const urlObj = new URL(url);
    path = urlObj.pathname;
    const params = Array.from(urlObj.searchParams.keys()).sort();
    if (params.length > 0) {
      query = params.map((key) => {
        const values = urlObj.searchParams.getAll(key);
        return values.map((val) => `${key}=${val}`).join("&");
      }).join("&");
    }
  } catch (e) {
    if (url.includes("?")) {
      const parts = url.split("?");
      path = parts[0].replace(/https?:\/\/[^\/]+/, "");
      const qParts = parts[1].split("&").sort();
      query = qParts.join("&");
    } else {
      path = url.replace(/https?:\/\/[^\/]+/, "");
    }
  }
  const canonicalUrl = query ? `${path}?${query}` : path;
  let bodyHash = "";
  let bodyLength = "";
  if (body) {
    const bodyWords = import_crypto_js.default.enc.Utf8.parse(body);
    const totalBytes = bodyWords.sigBytes;
    bodyHash = md5(bodyWords);
    bodyLength = totalBytes.toString();
  }
  return `${method.toUpperCase()}
${accept || ""}
${contentType || ""}
${bodyLength}
${timestamp}
${bodyHash}
` + canonicalUrl;
}
function generateXTrSignature(method, accept, contentType, url, body, useAltKey = false, customTimestamp = null) {
  const timestamp = customTimestamp || Date.now();
  const canonical = buildCanonicalString(method, accept, contentType, url, body, timestamp);
  const secret = useAltKey ? SECRET_KEY_ALT : SECRET_KEY_DEFAULT;
  const signatureB64 = hmacMd5(secret, canonical);
  return `${timestamp}|2|${signatureB64}`;
}
function movieBoxRequest(_0, _1) {
  return __async(this, arguments, function* (method, url, body = null, customHeaders = {}, isTokenFetch = false, sessionRetry = false) {
    initializeSession();
    let requestUrls = [url];
    try {
      const parsed = new URL(url);
      if (API_HOSTS.includes(parsed.origin)) {
        const path = `${parsed.pathname}${parsed.search}${parsed.hash}`;
        const preferredIndex = API_HOSTS.indexOf(preferredApiHost);
        const start = preferredIndex >= 0 ? preferredIndex : Math.max(0, API_HOSTS.indexOf(parsed.origin));
        requestUrls = API_HOSTS.slice(start).concat(API_HOSTS.slice(0, start)).map((host) => `${host}${path}`);
      }
    } catch (e) {}
    const headerContentType = customHeaders["Content-Type"] || (body ? "application/json; charset=utf-8" : "application/json");
    const accept = customHeaders["Accept"] || "application/json";
    let cachedToken = "";
    if (!isTokenFetch) {
      cachedToken = yield getCachedToken();
    }
    for (let hostIndex = 0; hostIndex < requestUrls.length; hostIndex++) {
      const requestUrl = requestUrls[hostIndex];
      const timestamp = Date.now();
      const xClientToken = generateXClientToken(timestamp);
      const xClientBuild = generateXClientBuild(timestamp);
      const xTrSignature = generateXTrSignature(method, accept, headerContentType, requestUrl, body, false, timestamp);
      const xClientInfo = JSON.stringify(__spreadProps(__spreadValues({}, PACKAGE_INFO), {
        os: "android",
        os_version: selectedAndroid,
        install_ch: "ps",
        device_id: deviceId,
        install_store: "official",
        gaid,
        brand: selectedBrand.toLowerCase(),
        model: selectedModel,
        system_language: "en",
        net: Math.random() < 0.5 ? "NETWORK_WIFI" : "NETWORK_MOBILE",
        region: "IN",
        timezone: selectedTimezone,
        sp_code: "40401",
        "X-Play-Mode": "2",
        "X-Client-Build": xClientBuild
      }));
      const headers = __spreadValues({
        "Accept": accept,
        "Content-Type": headerContentType,
        "Connection": "keep-alive",
        "x-client-token": xClientToken,
        "x-tr-signature": xTrSignature,
        "x-client-build": xClientBuild,
        "User-Agent": `${PACKAGE_INFO.package_name}/${PACKAGE_INFO.version_code} (Linux; U; Android ${selectedAndroid}; en_US; ${selectedModel}; Build/${selectedBuild}; Cronet/135.0.7012.3)`,
        "x-client-info": xClientInfo,
        "x-client-status": "0",
        "x-forwarded-for": forwardedIp
      }, customHeaders);
      if (cachedToken) headers["Authorization"] = `Bearer ${cachedToken}`;
      const options = { method, headers };
      if (body) options.body = body;
      try {
        const res = yield fetch(requestUrl, options);
        if (!res.ok) {
          // The current MovieBox client refreshes its visitor session after
          // either authorization status, then retries the original request
          // once. Do not loop on the refreshed request.
          if ((res.status === 401 || res.status === 403) && !isTokenFetch && !sessionRetry) {
            bearerToken = "";
            const freshToken = yield getCachedToken();
            if (freshToken)
              return yield movieBoxRequest(method, url, body, customHeaders, isTokenFetch, true);
          }
          if ([401, 403, 406, 407, 429, 500, 502, 503, 504].includes(res.status) && hostIndex + 1 < requestUrls.length) {
            yield new Promise((resolve) => setTimeout(resolve, res.status === 429 ? 350 : 100));
            continue;
          }
          return null;
        }
        const text = yield res.text();
        try {
          const successfulHost = new URL(requestUrl).origin;
          if (API_HOSTS.includes(successfulHost)) preferredApiHost = successfulHost;
        } catch (e) {}
        let parsed = null;
        try {
          parsed = JSON.parse(text);
        } catch (e) {
          parsed = text;
        }
        if (res.headers) {
          const xUser = res.headers.get("x-user");
          if (xUser) {
            try {
              const xUserJson = JSON.parse(xUser);
              const token = xUserJson.token;
              if (token && isTokenValid(token)) {
                bearerToken = token;
              }
            } catch (e) {
            }
          }
        }
        return {
          data: parsed,
          headers: res.headers
        };
      } catch (err) {
        if (hostIndex + 1 >= requestUrls.length) {
          console.error("[MovieBox Request Error]", err.message);
          return null;
        }
        yield new Promise((resolve) => setTimeout(resolve, 100));
      }
    }
    return null;
  });
}
function fetchTmdbDetails(tmdbId, mediaType) {
  return __async(this, null, function* () {
    var _a;
    try {
      const url = `${TMDB_BASE_URL}/${mediaType}/${tmdbId}?api_key=${TMDB_API_KEY}&append_to_response=external_ids`;
      const res = yield fetch(url, {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36",
          "Accept": "application/json",
          "Connection": "keep-alive"
        }
      });
      const data = yield res.json();
      return {
        title: mediaType === "movie" ? data.title || data.original_title : data.name || data.original_name,
        year: (data.release_date || data.first_air_date || "").substring(0, 4),
        imdbId: (_a = data.external_ids) == null ? void 0 : _a.imdb_id,
        originalTitle: data.original_title || data.original_name,
        seasons: Array.isArray(data.seasons) ? data.seasons.map((season) => ({
          seasonNumber: Number(season.season_number || 0),
          episodeCount: Number(season.episode_count || 0)
        })) : []
      };
    } catch (e) {
      console.error("[MovieBox TMDB Error]", e.message);
      return null;
    }
  });
}
function getAbsoluteEpisodeNumber(seasons, seasonNumber, episodeNumber) {
  if (!Array.isArray(seasons) || seasonNumber <= 1 || episodeNumber <= 0)
    return null;
  const counts = new Map(seasons.map((season) => [Number(season.seasonNumber), Number(season.episodeCount)]));
  let absoluteEpisode = episodeNumber;
  for (let season = 1; season < seasonNumber; season++) {
    const count = counts.get(season);
    if (!Number.isFinite(count) || count <= 0)
      return null;
    absoluteEpisode += count;
  }
  return absoluteEpisode;
}
function repairMovieBoxLanguageEncoding(value) {
  if (typeof value !== "string" || !/[ÃÂâÐÑØÙà¤]/u.test(value)) return value;
  try {
    const codePoints = Array.from(value, (character) => character.codePointAt(0));
    if (codePoints.some((codePoint) => codePoint > 255)) return value;
    const encoded = codePoints.map((codePoint) => `%${codePoint.toString(16).padStart(2, "0")}`).join("");
    const decoded = decodeURIComponent(encoded);
    return decoded && !decoded.includes("\uFFFD") ? decoded : value;
  } catch (_) {
    return value;
  }
}
function getMovieBoxDubLanguage(dub) {
  const read = (value) => {
    if (typeof value === "string" && value.trim()) return value.trim();
    if (value && typeof value === "object") {
      for (const key of ["lanName", "languageName", "name", "label", "language", "lang", "code"]) {
        const nested = read(value[key]);
        if (nested) return nested;
      }
    }
    return "";
  };
  const rawValue = [
    dub.lanName, dub.languageName, dub.language, dub.lan, dub.lang,
    dub.languageCode, dub.langCode, dub.lanCode, dub.title, dub.name, dub.code
  ].map(read).find(Boolean) || "Unknown";
  const raw = repairMovieBoxLanguageEncoding(rawValue);
  const suffix = raw.match(/\s+(dub|sub)$/i)?.[1];
  const base = suffix ? raw.replace(/\s+(dub|sub)$/i, "").trim() : raw;
  const aliases = {
    en: "English", eng: "English", english: "English",
    hi: "Hindi", hin: "Hindi", hindi: "Hindi", in: "Hindi",
    ja: "Japanese", jpn: "Japanese", jp: "Japanese", japanese: "Japanese",
    zh: "Chinese", zho: "Chinese", chinese: "Chinese",
    fr: "French", fra: "French", french: "French",
    es: "Spanish", spa: "Spanish", spanish: "Spanish",
    esla: "Spanish (Latin America)", "spanish latin america": "Spanish (Latin America)", español: "Spanish",
    pt: "Portuguese", por: "Portuguese", portuguese: "Portuguese", português: "Portuguese",
    ptbr: "Portuguese (Brazil)", "portuguese brazil": "Portuguese (Brazil)",
    de: "German", deu: "German", german: "German",
    ko: "Korean", kor: "Korean", korean: "Korean",
    ru: "Russian", rus: "Russian", russian: "Russian",
    ar: "Arabic", ara: "Arabic", arabic: "Arabic", العربية: "Arabic",
    it: "Italian", ita: "Italian", italian: "Italian",
    th: "Thai", tha: "Thai", thai: "Thai",
    vi: "Vietnamese", vie: "Vietnamese", vietnamese: "Vietnamese",
    id: "Indonesian", ind: "Indonesian", indonesian: "Indonesian", "bahasa indonesia": "Indonesian",
    ms: "Malay", msa: "Malay", malay: "Malay",
    te: "Telugu", tel: "Telugu", ta: "Tamil", tam: "Tamil",
    bn: "Bengali", ben: "Bengali", বাংলা: "Bengali", tr: "Turkish", tur: "Turkish",
    "हिन्दी": "Hindi", "हिंदी": "Hindi", "中文": "Chinese", "ไทย": "Thai",
    "русский": "Russian", "français": "French", "tiếng việt": "Vietnamese",
    "اردو": "Urdu", "ਪੰਜਾਬੀ": "Punjabi", filipino: "Filipino", kiswahili: "Swahili",
    "bahasa melayu": "Malay"
  };
  const normalizedBase = base.toLowerCase().replace(/[_-]+/g, " ").trim();
  const language = aliases[normalizedBase.replace(/\s+/g, " ")] || base;
  return suffix ? `${language} ${suffix[0].toUpperCase()}${suffix.slice(1).toLowerCase()}` : language;
}
function normalizeTitle(s) {
  if (!s)
    return "";
  return s.replace(/\[.*?\]/g, " ").replace(/\([^)]*\)/g, " ").replace(/\b(dub|dubbed|hd|4k|hindi|tamil|telugu|dual audio)\b/gi, " ").trim().toLowerCase().replace(/:/g, " ").replace(/[^\w\s]/g, " ").replace(/\s+/g, " ");
}
function parseQualityNumber(value) {
  const match = String(value || "").match(/(\d{3,4})/);
  return match ? parseInt(match[1], 10) : 0;
}
function getFormatType(url) {
  const u = String(url || "").toLowerCase();
  if (u.includes(".mpd"))
    return "DASH";
  if (u.includes(".m3u8"))
    return "HLS";
  if (u.includes(".mp4"))
    return "MP4";
  if (u.includes(".mkv"))
    return "MKV";
  return "VIDEO";
}
function extractPolicyResource(signCookie) {
  var _a, _b;
  if (!signCookie || typeof signCookie !== "string")
    return null;
  const edgeMatch = signCookie.match(/Edge-Cache-Cookie=urlprefix=([^:;\s]+)/);
  if (edgeMatch) {
    try {
      let std = edgeMatch[1].replace(/_/g, "/").replace(/-/g, "+");
      const rem = (4 - std.length % 4) % 4;
      if (rem > 0)
        std += "=".repeat(rem);
      const decoded = import_crypto_js.default.enc.Base64.parse(std).toString(import_crypto_js.default.enc.Utf8).replace(/\/+$/, "");
      if (decoded)
        return `${decoded}/index.mpd`;
    } catch (_) {
    }
  }
  const cfMatch = signCookie.match(/CloudFront-Policy=([^;]+)/);
  if (cfMatch) {
    try {
      const policyRaw = cfMatch[1];
      let cfB64 = policyRaw.replace(/-/g, "+").replace(/~/g, "/").replace(/_/g, "=");
      const rem = cfB64.length % 4;
      if (rem > 0)
        cfB64 += "=".repeat(rem);
      let decodedJson = null;
      try {
        decodedJson = import_crypto_js.default.enc.Base64.parse(cfB64).toString(import_crypto_js.default.enc.Utf8);
      } catch (_) {
        let stdB64 = policyRaw.replace(/-/g, "+").replace(/_/g, "/");
        const rem2 = stdB64.length % 4;
        if (rem2 > 0)
          stdB64 += "=".repeat(rem2);
        decodedJson = import_crypto_js.default.enc.Base64.parse(stdB64).toString(import_crypto_js.default.enc.Utf8);
      }
      if (decodedJson) {
        const root = JSON.parse(decodedJson);
        const resource = (_b = (_a = root == null ? void 0 : root.Statement) == null ? void 0 : _a[0]) == null ? void 0 : _b.Resource;
        if (resource && typeof resource === "string") {
          const trimmed = resource.replace(/[\*\/]+$/, "");
          return trimmed.toLowerCase().endsWith(".mpd") ? trimmed : `${trimmed}/index.mpd`;
        }
      }
    } catch (_) {
    }
  }
  return null;
}

// src/moviebox/index.js
function isMovieBoxEpisodicType(mediaType) {
  const normalized = String(mediaType || "").trim().toLowerCase().replace(/[ _]+/g, "-");
  return ["tv", "tv-series", "series", "show", "anime", "anime-series", "episodic"].includes(normalized);
}
function getStreams(tmdbId, mediaType, seasonNum = 1, episodeNum = 1) {
  return __async(this, null, function* () {
    console.log(`[MovieBox] Querying streams for TMDB: ${tmdbId}, Type: ${mediaType}`);
    // Warm the visitor session while TMDB resolves; both are independent and
    // getCachedToken() dedupes concurrent callers.
    initializeSession();
    getCachedToken().catch(() => null);
    const details = yield fetchTmdbDetails(tmdbId, mediaType);
    if (!details)
      return [];
    let subjects = yield searchMovieBox(details.title);
    console.log(`[MovieBox] Search "${details.title}" returned ${subjects.length} candidates`);
    console.log(`[MovieBox] Candidate titles: ${subjects.slice(0, 12).map((item) => `${item.title || "(untitled)"} [type ${item.subjectType}, ${item.year || item.releaseDate || "year unknown"}]`).join("; ")}`);
    const isEpisodic = isMovieBoxEpisodicType(mediaType);
    const requestedSeason = isEpisodic ? seasonNum : null;
    let bestMatch = findBestMatch(subjects, details.title, details.year, mediaType, requestedSeason);
    if (!bestMatch && details.originalTitle && details.originalTitle !== details.title) {
      subjects = yield searchMovieBox(details.originalTitle);
      console.log(`[MovieBox] Original-title search returned ${subjects.length} candidates`);
      bestMatch = findBestMatch(subjects, details.originalTitle, details.year, mediaType, requestedSeason);
    }
    if (bestMatch) {
      console.log(`[MovieBox] Matched "${bestMatch.title}" (${bestMatch.year || "year unknown"})`);
      const s = isEpisodic ? seasonNum : 0;
      const e = isEpisodic ? episodeNum : 0;
      const localStreams = yield getStreamLinks(bestMatch.subjectId, s, e, details.title, mediaType);
      if (localStreams.length || !isEpisodic)
        return localStreams;
      const absoluteEpisode = getAbsoluteEpisodeNumber(details.seasons, Number(seasonNum), Number(episodeNum));
      if (!absoluteEpisode || absoluteEpisode === episodeNum)
        return localStreams;
      console.log(`[MovieBox] Season-local S${s}E${e} had no streams; trying show-wide episode ${absoluteEpisode}`);
      const absoluteStreams = yield getStreamLinks(bestMatch.subjectId, 1, absoluteEpisode, details.title, mediaType);
      return absoluteStreams.map((stream) => ({
        ...stream,
        title: String(stream.title || '').replace(`S1E${absoluteEpisode}`, `S${s}E${e}`)
      }));
    }
    console.log(`[MovieBox] No matching content found for: ${details.title}`);
    return [];
  });
}
function searchMovieBox(query) {
  return __async(this, null, function* () {
    const url = `${API_BASE}/wefeed-mobile-bff/subject-api/search/v2`;
    const body = JSON.stringify({ keyword: query, page: 1, perPage: 15, subjectType: 0 });
    const response = yield movieBoxRequest("POST", url, body);
    if (response && response.data && response.data.data && response.data.data.results) {
      let allSubjects = [];
      response.data.data.results.forEach((group) => {
        if (group.subjects) {
          allSubjects = allSubjects.concat(group.subjects);
        }
      });
      return allSubjects;
    }
    return [];
  });
}
function findBestMatch(subjects, tmdbTitle, tmdbYear, mediaType, requestedSeason = null) {
  const normTmdbTitle = normalizeTitle(tmdbTitle);
  if (!normTmdbTitle)
    return null;
  const targetType = mediaType === "movie" ? 1 : 2;
  let bestMatch = null;
  let bestScore = 0;
  for (const subject of subjects) {
    if (subject.subjectType !== targetType)
      continue;
    const title = subject.title;
    let normTitle = normalizeTitle(title);
    if (!normTitle)
      continue;
    const seasonSuffix = String(title || "").match(/(?:^|\s)(?:season\s*|s\s*)(\d+)\s*(?:[-–]\s*(?:season\s*|s\s*)?(\d+))?\s*$/i);
    if (seasonSuffix) {
      const firstSeason = Number(seasonSuffix[1]);
      const lastSeason = Number(seasonSuffix[2] || seasonSuffix[1]);
      if (targetType !== 2 || requestedSeason == null || Number(requestedSeason) < firstSeason || Number(requestedSeason) > lastSeason)
        continue;
      normTitle = normalizeTitle(String(title).slice(0, seasonSuffix.index));
    }
    const yearValue = subject.year || subject.releaseDate || "";
    const yearMatch = String(yearValue).match(/\d{4}/);
    const year = yearMatch ? yearMatch[0] : null;
    let score = 0;
    if (normTitle === normTmdbTitle)
      score += seasonSuffix ? 70 : 75;
    else if (normTitle.includes(normTmdbTitle) || normTmdbTitle.includes(normTitle))
      score += 10;
    if (tmdbYear && year && tmdbYear == year)
      score += 30;
    else if (tmdbYear && year)
      score -= 10;
    if (score > bestScore) {
      bestScore = score;
      bestMatch = subject;
    }
  }
  if (bestScore >= 60)
    return bestMatch;
  return null;
}
// play-info often returns only a 15-minute preview (".../preview/..." DASH, duration 900 s)
// for the original/Hindi audio; the full files are in the resource list instead.
function isMovieBoxPreview(stream, url) {
  const u = String(url || (stream && stream.url) || "");
  if (/\/preview\//i.test(u)) return true;
  const d = Number(stream && stream.duration);
  return d > 0 && d <= 960;
}
// "480,720,1080" -> 1080 (adaptive DASH/HLS: label by the best rendition).
function maxQualityNumber(value) {
  const nums = String(value || "").match(/\d{3,4}/g) || [];
  return nums.reduce((best, n) => Math.max(best, parseInt(n, 10)), 0);
}
function isMovieBoxPlaceholderUrl(value) {
  const lower = String(value || "").toLowerCase();
  return lower.includes("1c7de0bd3393702d9191801f15f88f8d") ||
    lower.includes("9a0461bc39da389663bf3dbb17091d3f") ||
    lower.includes("b164fbfb4347792950bdfbfb563d39d9") ||
    lower.includes("/notice.mp4") ||
    (lower.includes("macdn.aoneroom.com") && lower.includes("/other/"));
}
function isUnsupportedMovieBoxHost(value) {
  try {
    const host = new URL(String(value || "")).hostname.toLowerCase();
    return host === "youtu.be" || host.endsWith(".youtube.com") || host === "youtube.com" ||
      host === "dai.ly" || host.endsWith(".dailymotion.com") || host === "dailymotion.com";
  } catch (e) {
    return true;
  }
}
function movieBoxResourceListUrl(subjectId, season, episode) {
  const query = new URLSearchParams({ subjectId: String(subjectId), page: "1", perPage: "20" });
  if (season > 0 && episode > 0) {
    query.set("se", String(season));
    query.set("ep", String(episode));
  }
  return `${API_BASE}/wefeed-mobile-bff/subject-api/resource?${query.toString()}`;
}
function movieBoxResourceListFallbackUrl(subjectId, season, episode) {
  const query = new URLSearchParams({
    subjectId: String(subjectId), page: "1", perPage: "20", all: "0",
    startPosition: "1", endPosition: "1", pagerMode: "2", resolution: "0", isVip: "true"
  });
  if (season > 0 && episode > 0) {
    query.set("se", String(season));
    query.set("epFrom", String(episode));
    query.set("epTo", String(episode));
  }
  return `${API_BASE}/wefeed-mobile-bff/subject-api/resource/v2?${query.toString()}`;
}
function movieBoxResourcePositionUrl(subjectId, resourceId, failedUrl) {
  const query = new URLSearchParams({ subjectId: String(subjectId), resourceId: String(resourceId), failUrl: String(failedUrl), failCode: "404", resourceNum: "0", isVip: "true" });
  return `${API_BASE}/wefeed-mobile-bff/subject-api/resource-position/v2?${query.toString()}`;
}
function movieBoxResourceItems(response) {
  const payload = response && response.data;
  const data = payload && payload.data;
  const list = (data && data.list) || (payload && payload.list) || [];
  return Array.isArray(list) ? list : [];
}
function recoverMovieBoxResource(subjectId, resourceId, failedUrl, season, episode) {
  return __async(this, null, function* () {
    const path = movieBoxResourcePositionUrl(subjectId, resourceId, failedUrl).replace(API_BASE, "");
    const attempts = [];
    for (const host of API_HOSTS) {
      const response = yield movieBoxRequest("GET", `${host}${path}`, null);
      const candidates = movieBoxResourceItems(response);
      const recovered = candidates.find((candidate) => {
        const candidateId = candidate.resourceId != null ? String(candidate.resourceId) : String(candidate.id || "");
        const candidateSeason = Number(candidate.se != null ? candidate.se : 0);
        const candidateEpisode = Number(candidate.ep != null ? candidate.ep : 0);
        const candidateUrl = candidate.resourceLink || candidate.url || "";
        return candidateId === String(resourceId) && candidateSeason === season && candidateEpisode === episode &&
          !!candidateUrl && !isMovieBoxPlaceholderUrl(candidateUrl) && !isUnsupportedMovieBoxHost(candidateUrl);
      });
      attempts.push(`${host.replace("https://", "").replace("http://", "")}:${candidates.length}`);
      if (recovered) {
        return recovered;
      }
    }
    console.log(`[MovieBox] Resource-position recovery for S${season}E${episode} id=${resourceId}: ${attempts.join(", ")}`);
    return null;
  });
}
function getStreamLinks(subjectId, season = 0, episode = 0, mediaTitle = "", mediaType = "movie") {
  return __async(this, null, function* () {
    const subjectUrl = `${API_BASE}/wefeed-mobile-bff/subject-api/get?subjectId=${subjectId}`;
    const detailRes = yield movieBoxRequest("GET", subjectUrl);
    if (!detailRes || !detailRes.data || !detailRes.data.data)
      return [];
    const subjectData = detailRes.data.data;
    const subjectIds = [];
    let originalLang = "Original";
    let matchedIsOriginal = false;
    let dubs = subjectData.dubs;
    // subject-api/get usually carries the dub list; the app's dedicated dub-info
    // endpoint (same shape, with an explicit "original" flag) fills in when it doesn't.
    if (!Array.isArray(dubs) || dubs.length === 0) {
      const dubInfo = yield movieBoxRequest("GET", `${API_BASE}/wefeed-mobile-bff/subject-api/dub-info?subjectId=${encodeURIComponent(subjectId)}`, null);
      const infoDubs = dubInfo && dubInfo.data && dubInfo.data.data && dubInfo.data.data.dubs;
      if (Array.isArray(infoDubs)) dubs = infoDubs;
    }
    if (Array.isArray(dubs)) {
      const seenSubjectIds = new Set([String(subjectId)]);
      dubs.forEach((dub) => {
        if (!dub || typeof dub !== "object") return;
        const dubId = dub.subjectId != null ? dub.subjectId : dub.id;
        if (dubId == null || String(dubId).trim() === "") return;
        const normalizedId = String(dubId);
        const language = getMovieBoxDubLanguage(dub);
        if (normalizedId === String(subjectId)) {
          originalLang = language || "Original";
          matchedIsOriginal = dub.original === true;
          return;
        }
        if (seenSubjectIds.has(normalizedId)) return;
        seenSubjectIds.add(normalizedId);
        subjectIds.push({ id: dubId, lang: language, original: dub.original === true });
      });
    }
    subjectIds.unshift({ id: subjectId, lang: originalLang, original: matchedIsOriginal });
    // Original audio first, then Hindi, then the other dubs/subs. Stable sort keeps
    // this order within each quality tier of the final list.
    subjectIds.sort((a, b) => {
      const priority = (item) => item.original || /^original/i.test(String(item.lang || "")) ? 0 :
        /hindi|\bhi\b/i.test(String(item.lang || "")) ? 1 :
        /japanese|\bja\b/i.test(String(item.lang || "")) ? 2 : 3;
      return priority(a) - priority(b);
    });
    const allStreams = [];
    initializeSession();
    const userAgent = `${PACKAGE_INFO.package_name}/${PACKAGE_INFO.version_code} (Linux; U; Android ${selectedAndroid}; en_US; ${selectedModel}; Build/${selectedBuild}; Cronet/135.0.7012.3)`;
    const subjectStreams = yield Promise.all(subjectIds.map(async (item, subjectIndex) => {
      const itemStreams = [];
      let recoveryAttempts = 0;
      try {
        const subjectUrl = `${API_BASE}/wefeed-mobile-bff/subject-api/get?subjectId=${encodeURIComponent(item.id)}`;
        const playUrlV2 = `${API_BASE}/wefeed-mobile-bff/subject-api/play-info/v2?subjectId=${encodeURIComponent(item.id)}&se=${season}&ep=${episode}`;
        // Details and playback data are independent; fetch them together so
        // each language variant avoids an unnecessary network round trip.
        const [detailRes, playV2Res] = await Promise.all([
          movieBoxRequest("GET", subjectUrl, null),
          movieBoxRequest("GET", playUrlV2, null)
        ]);
        const itemSubjectData = detailRes && detailRes.data && detailRes.data.data || {};
        let playRes = playV2Res;
        let streamsList = playRes && playRes.data && playRes.data.data && Array.isArray(playRes.data.data.streams)
          ? playRes.data.data.streams
          : [];
        const hasUsableV2Streams = streamsList.some((stream) => {
          const url = stream && (extractPolicyResource(stream.signCookie) || stream.url || "");
          return !!url && !isMovieBoxPlaceholderUrl(url) && !isUnsupportedMovieBoxHost(url) && !isMovieBoxPreview(stream, url);
        });
        // Some catalog entries return an empty/notice-only v2 response while
        // the legacy play-info endpoint still has the exact requested episode.
        if (!hasUsableV2Streams) {
          const legacyPlayRes = await movieBoxRequest("GET", `${API_BASE}/wefeed-mobile-bff/subject-api/play-info?subjectId=${encodeURIComponent(item.id)}&se=${season}&ep=${episode}`, null);
          const legacyStreams = legacyPlayRes && legacyPlayRes.data && legacyPlayRes.data.data && Array.isArray(legacyPlayRes.data.data.streams)
            ? legacyPlayRes.data.data.streams
            : [];
          if (legacyStreams.length) {
            playRes = legacyPlayRes;
            streamsList = legacyStreams;
          }
        }
        const returnedPlaybackVariants = streamsList.length;
        console.log(`[MovieBox] Subject ${subjectIndex + 1}/${subjectIds.length} (${item.lang || "Original"}) returned ${returnedPlaybackVariants} play-info streams`);
        let hasValidStream = false;
        if (playRes && playRes.data && playRes.data.data) {
          const playData = playRes.data.data;
          if (Array.isArray(streamsList) && streamsList.length > 0) {
            for (const stream of streamsList) {
              const rawStreamUrl = stream.url || "";
              const signCookie = stream.signCookie || null;
              const policyUrl = extractPolicyResource(signCookie);
              const finalStreamUrl = policyUrl || rawStreamUrl;
              if (!finalStreamUrl || isMovieBoxPlaceholderUrl(finalStreamUrl) || isUnsupportedMovieBoxHost(finalStreamUrl))
                continue;
              if (isMovieBoxPreview(stream, finalStreamUrl)) {
                console.log(`[MovieBox] Skipping ${item.lang || "Original"} preview (${stream.duration || "?"}s)`);
                continue;
              }
              let formatType = getFormatType(finalStreamUrl);
              if (stream.format && stream.format.toUpperCase() === "HLS")
                formatType = "HLS";
              const qualLabel = stream.resolutions || stream.quality || "Auto";
              const qualNum = maxQualityNumber(qualLabel) || parseQualityNumber(qualLabel);
              const quality = qualNum ? `${qualNum}p` : "Auto";
              const streamId = stream.id || `${item.id}|${season}|${episode}`;
              const subtitles = [];
              const movieBoxCaptionLookup = { subjectId: item.id, streamId, lang: item.lang, episode };
              itemStreams.push({
                name: "MovieBox",
                title: `${mediaTitle}${season > 0 ? ` S${season}E${episode}` : ""} (${item.lang}) - ${quality} [${formatType}]`,
                url: finalStreamUrl,
                quality,
                // Direct MP4s on bcdn*.hakunaymatata.com answer 429 when sent the API-site Referer.
                headers: __spreadValues(/\.mp4(\?|$)/i.test(finalStreamUrl) ? {
                  "User-Agent": userAgent
                } : {
                  "Referer": MOVIEBOX_STREAM_REFERER,
                  "User-Agent": userAgent
                }, signCookie ? { "Cookie": signCookie.split(";").map((part) => part.trim()).filter(Boolean).join("; ") } : {}),
                language: item.lang,
                subtitles,
                movieBoxCaptionLookup,
                provider: "moviebox"
              });
              hasValidStream = true;
            }
          }
          // Always merge the resource list: it carries the full-length files at every
          // resolution (play-info often has one rendition, or only a 15-minute preview).
          {
            const resourceUrls = [
              movieBoxResourceListUrl(item.id, season, episode),
              movieBoxResourceListFallbackUrl(item.id, season, episode),
              // Collection-style catalogs sometimes ignore the episode-scoped
              // list but expose the same exact se/ep rows in their base listing.
              // Results below are still required to match the requested SxE.
              movieBoxResourceListUrl(item.id, 0, 0)
            ];
            const resourceCandidates = (await Promise.all(
              resourceUrls.map((resourceUrl) => movieBoxRequest("GET", resourceUrl, null))
            )).map((response) => ({ response, items: movieBoxResourceItems(response) }));
            const exactEpisodeCount = (items) => items.filter((resource) => {
                const resourceSeason = Number(resource.se != null ? resource.se : 0);
                const resourceEpisode = Number(resource.ep != null ? resource.ep : 0);
                return (season === 0 && episode === 0) || (resourceSeason === season && resourceEpisode === episode);
            }).length;
            resourceCandidates.sort((left, right) =>
              exactEpisodeCount(right.items) - exactEpisodeCount(left.items) || right.items.length - left.items.length
            );
            const resourceRes = resourceCandidates[0] && resourceCandidates[0].response;
            const fallbackItems = resourceCandidates[0] ? resourceCandidates[0].items : [];
            const fallbackSummary = fallbackItems.slice(0, 5).map((resource) => {
              let host = "";
              try { host = new URL(String(resource.resourceLink || resource.url || "")).hostname; } catch (e) {}
              return `${String(resource.title || "").slice(0, 80)} S${resource.se || 0}E${resource.ep || 0} id=${resource.resourceId || resource.id || "-"} host=${host} placeholder=${isMovieBoxPlaceholderUrl(resource.resourceLink || resource.url || "")}`;
            }).join("; ");
            console.log(`[MovieBox] Resource fallback returned ${fallbackItems.length} episode entries: ${fallbackSummary}`);
            let detectors = playData.resourceDetectors;
            if (!Array.isArray(detectors)) {
              detectors = Array.isArray(itemSubjectData.resourceDetectors)
                ? itemSubjectData.resourceDetectors
                : subjectData.resourceDetectors;
            }
            if (Array.isArray(detectors)) {
              for (const detector of detectors) {
                if (Array.isArray(detector.resolutionList)) {
                  for (const video of detector.resolutionList) {
                    if (!video.resourceLink)
                      continue;
                    const se = Number(video.se != null ? video.se : 0);
                    const ep = Number(video.ep != null ? video.ep : 0);
                    if ((season > 0 || episode > 0) && (se !== season || ep !== episode)) {
                      continue;
                    }
                    let resourceUrl = video.resourceLink;
                    if (isMovieBoxPlaceholderUrl(resourceUrl)) {
                      const resourceId = video.resourceId || video.id;
                      if (resourceId == null || subjectIndex >= 2 || recoveryAttempts >= 2)
                        continue;
                      recoveryAttempts++;
                      const recovered = await recoverMovieBoxResource(item.id, resourceId, resourceUrl, season, episode);
                      resourceUrl = recovered && (recovered.resourceLink || recovered.url);
                    }
                    if (!resourceUrl || isMovieBoxPlaceholderUrl(resourceUrl) || isUnsupportedMovieBoxHost(resourceUrl))
                      continue;
                    const quality = video.resolution ? `${video.resolution}p` : "Auto";
                    const detectorResourceId = video.resourceId || video.id;
                    itemStreams.push({
                      name: "MovieBox",
                      title: `${mediaTitle}${season > 0 ? ` S${season}E${episode}` : ""} (${item.lang}) - ${quality} [Fallback]`,
                      url: resourceUrl,
                      quality,
                      headers: {
                        "User-Agent": userAgent
                      },
                      language: item.lang,
                      subtitles: [],
                      // Captions are keyed by resource id, so detector files get them too.
                      movieBoxCaptionLookup: detectorResourceId != null ? { subjectId: item.id, streamId: detectorResourceId, lang: item.lang, episode } : undefined,
                      provider: "moviebox"
                    });
                    hasValidStream = true;
                  }
                }
              }
            }
            for (const resource of movieBoxResourceItems(resourceRes)) {
              const resourceSeason = Number(resource.se != null ? resource.se : 0);
              const resourceEpisode = Number(resource.ep != null ? resource.ep : 0);
              if ((season > 0 || episode > 0) && (resourceSeason !== season || resourceEpisode !== episode))
                continue;
              let resourceUrl = resource.resourceLink || resource.url || "";
              if (isMovieBoxPlaceholderUrl(resourceUrl)) {
                const resourceId = resource.resourceId != null ? resource.resourceId : resource.id;
                if (resourceId == null || subjectIndex >= 2 || recoveryAttempts >= 2)
                  continue;
                recoveryAttempts++;
                const recovered = await recoverMovieBoxResource(item.id, resourceId, resourceUrl, season, episode);
                resourceUrl = recovered && (recovered.resourceLink || recovered.url);
              }
              if (!resourceUrl || isMovieBoxPlaceholderUrl(resourceUrl) || isUnsupportedMovieBoxHost(resourceUrl))
                continue;
              const resourceId = resource.resourceId || resource.id || `${item.id}|${season}|${episode}`;
              const qualityNumber = parseQualityNumber(resource.resolution || resource.quality);
              const quality = qualityNumber ? `${qualityNumber}p` : "Auto";
              if (itemStreams.some((stream) => stream.url === resourceUrl))
                continue;
              const subtitles = [];
              const movieBoxCaptionLookup = { subjectId: item.id, streamId: resourceId, lang: item.lang, episode };
              itemStreams.push({
                name: "MovieBox",
                title: `${mediaTitle}${season > 0 ? ` S${season}E${episode}` : ""} (${item.lang}) - ${quality} [${getFormatType(resourceUrl)}]`,
                url: resourceUrl,
                quality,
                // Recovered direct CDN files reject the API-site Referer and
                // can return 429; upstream MovieBox-TUI forwards UA only here.
                headers: { "User-Agent": userAgent },
                language: item.lang,
                subtitles,
                movieBoxCaptionLookup,
                provider: "moviebox"
              });
              hasValidStream = true;
            }
          }
        }
      } catch (err) {
        console.error(`[MovieBox Stream Fetch Error] ID: ${item.id}`, err.message);
      }
      return itemStreams;
    }));
    subjectStreams.forEach((streams) => allStreams.push(...streams));
    const qualityRank = {
      "2160p": 2160,
      "4k": 2160,
      "1440p": 1440,
      "1080p": 1080,
      "720p": 720,
      "480p": 480,
      "360p": 360,
      "240p": 240,
      "auto": 1
    };
    allStreams.sort((a, b) => {
      var _a, _b;
      const qa = qualityRank[(_a = a.quality) == null ? void 0 : _a.toLowerCase()] || 0;
      const qb = qualityRank[(_b = b.quality) == null ? void 0 : _b.toLowerCase()] || 0;
      return qb - qa;
    });
    const uniqueStreams = [];
    const seenStreamKeys = new Set();
    for (const stream of allStreams) {
      const languageKey = String(stream.language || "Original").trim().toLocaleLowerCase();
      const streamKey = `${stream.url}\n${languageKey}`;
      if (!stream.url || isMovieBoxPlaceholderUrl(stream.url) || isUnsupportedMovieBoxHost(stream.url) || seenStreamKeys.has(streamKey))
        continue;
      seenStreamKeys.add(streamKey);
      uniqueStreams.push(stream);
    }
    // Caption lookups are optional. Do not hold playable streams while slow
    // subtitle mirrors retry; audio-language variants remain immediately usable.
    const captionLookups = Promise.all(uniqueStreams.map(async (stream) => {
      const lookup = stream.movieBoxCaptionLookup;
      delete stream.movieBoxCaptionLookup;
      if (!lookup) return [stream, []];
      try { return [stream, await fetchSubtitles(lookup.subjectId, lookup.streamId, lookup.lang, lookup.episode)]; }
      catch (_) { return [stream, []]; }
    }));
    // Check every link while captions load; dead/expired CDN links are dropped.
    const linkChecks = Promise.all(uniqueStreams.map((stream) => checkMovieBoxStream(stream)));
    let captionTimer;
    const captions = yield Promise.race([
      captionLookups,
      new Promise((resolve) => { captionTimer = setTimeout(() => resolve(null), 3000); })
    ]);
    if (captionTimer) clearTimeout(captionTimer);
    if (Array.isArray(captions)) {
      captions.forEach(([stream, subtitles]) => { stream.subtitles = subtitles; });
    }
    const alive = yield linkChecks;
    const working = uniqueStreams.filter((stream, i) => alive[i]);
    console.log(`[MovieBox] Link check: ${working.length}/${uniqueStreams.length} working`);
    return working;
  });
}
// A link is kept unless the host definitively refuses it (4xx/5xx, or a manifest that isn't one).
// Timeouts keep the link: a slow check is not proof it's dead.
function checkMovieBoxStream(stream) {
  return __async(this, null, function* () {
    const url = String(stream.url || "");
    const isManifest = /\.(mpd|m3u8)(\?|$)/i.test(url) || /\/(dash|hls|low)\//i.test(url);
    const headers = Object.assign({}, stream.headers || {}, isManifest ? {} : { Range: "bytes=0-1" });
    let timer;
    try {
      const res = yield Promise.race([
        fetch(url, { headers, timeoutMs: 5000 }),
        new Promise((resolve) => { timer = setTimeout(() => resolve(null), 5500); })
      ]);
      if (!res || !res.status) return true;
      if (res.status >= 400) return false;
      if (isManifest) {
        const body = String(yield res.text()).trimStart().slice(0, 200);
        return /^(#EXTM3U|<\?xml|<MPD)/i.test(body);
      }
      return true;
    } catch (e) {
      return true;
    } finally {
      if (timer) clearTimeout(timer);
    }
  });
}
function fetchSubtitles(subjectId, streamId, langLabel, episodeNum) {
  return __async(this, null, function* () {
    const subtitles = [];
    const streamCapUrl = `${API_BASE}/wefeed-mobile-bff/subject-api/get-stream-captions?subjectId=${subjectId}&streamId=${streamId}`;
    const extCapUrl = `${API_BASE}/wefeed-mobile-bff/subject-api/get-ext-captions?subjectId=${subjectId}&resourceId=${streamId}&episode=${Number(episodeNum) || 0}`;
    const responses = yield Promise.all([
      movieBoxRequest("GET", streamCapUrl, null).catch(() => null),
      movieBoxRequest("GET", extCapUrl, null).catch(() => null)
    ]);
    const seen = new Set();
    responses.forEach((response, index) => {
      const captions = response && response.data && response.data.data && response.data.data.extCaptions;
      if (!Array.isArray(captions))
        return;
      captions.forEach((cap) => {
        if (!cap.url || seen.has(cap.url))
          return;
        seen.add(cap.url);
        const rawLanguage = index === 0
          ? cap.language || cap.lanName || cap.lan || "en"
          : cap.lan || cap.lanName || cap.language || "en";
        const language = repairMovieBoxLanguageEncoding(String(rawLanguage));
        const subtitleLabel = repairMovieBoxLanguageEncoding(String(cap.lanName || cap.language || cap.lan || "Subtitle"));
        subtitles.push({
          url: cap.url,
          language,
          name: `${subtitleLabel} (${repairMovieBoxLanguageEncoding(String(langLabel || "Original"))})`,
          headers: { "Referer": API_BASE }
        });
      });
    });
    return subtitles;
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
