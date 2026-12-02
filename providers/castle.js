'use strict';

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
var __getOwnPropSymbols = Object.getOwnPropertySymbols;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __propIsEnum = Object.prototype.propertyIsEnumerable;
var __defNormalProp = (_0x1bd8fe, _0x43a10c, _0x256223) => _0x43a10c in _0x1bd8fe ? __defProp(_0x1bd8fe, _0x43a10c, {
  enumerable: true,
  configurable: true,
  writable: true,
  value: _0x256223
}) : _0x1bd8fe[_0x43a10c] = _0x256223;
var __spreadValues = (_0x82eee6, _0x25a6e1) => {
  for (var _0xf7c831 in _0x25a6e1 ||= {}) {
    if (__hasOwnProp.call(_0x25a6e1, _0xf7c831)) {
      __defNormalProp(_0x82eee6, _0xf7c831, _0x25a6e1[_0xf7c831]);
    }
  }
  if (__getOwnPropSymbols) {
    for (var _0xf7c831 of __getOwnPropSymbols(_0x25a6e1)) {
      if (__propIsEnum.call(_0x25a6e1, _0xf7c831)) {
        __defNormalProp(_0x82eee6, _0xf7c831, _0x25a6e1[_0xf7c831]);
      }
    }
  }
  return _0x82eee6;
};
var __async = (_0x56dc30, _0x4ed561, _0x267797) => {
  return new Promise((_0x170526, _0x13dda8) => {
    var _0x5e18b1 = _0x51d46c => {
      try {
        _0x4b0257(_0x267797.next(_0x51d46c));
      } catch (_0x478a26) {
        _0x13dda8(_0x478a26);
      }
    };
    var _0x5c517a = _0x4da371 => {
      try {
        _0x4b0257(_0x267797.throw(_0x4da371));
      } catch (_0x2893a0) {
        _0x13dda8(_0x2893a0);
      }
    };
    var _0x4b0257 = _0x29e7e7 => _0x29e7e7.done ? _0x170526(_0x29e7e7.value) : Promise.resolve(_0x29e7e7.value).then(_0x5e18b1, _0x5c517a);
    _0x4b0257((_0x267797 = _0x267797.apply(_0x56dc30, _0x4ed561)).next());
  });
};
var TMDB_API_KEY = "439c478a771f35c05022f9feabcca01c";
var TMDB_BASE_URL = "https://api.themoviedb.org/3";
var CASTLE_BASE = "https://api.hlowb.com";
var PKG = "com.external.castle";
var CHANNEL = "IndiaA";
var CLIENT = "1";
var LANG = "en-US";
var API_HEADERS = {
  "User-Agent": "okhttp/4.9.3",
  Accept: "application/json",
  "Accept-Language": "en-US,en;q=0.9",
  Connection: "Keep-Alive",
  Referer: CASTLE_BASE
};
var PLAYBACK_HEADERS = {
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Safari/537.36",
  Accept: "video/webm,video/ogg,video/*;q=0.9,application/ogg;q=0.7,audio/*;q=0.6,*/*;q=0.5",
  "Accept-Language": "en-US,en;q=0.9",
  "Accept-Encoding": "identity",
  Connection: "keep-alive",
  "Sec-Fetch-Dest": "video",
  "Sec-Fetch-Mode": "no-cors",
  "Sec-Fetch-Site": "cross-site",
  DNT: "1"
};
function makeRequest(_0x1b363e) {
  return __async(this, arguments, function* (_0x3d5cba, _0x27b3ee = {}) {
    try {
      const _0x1c6c59 = yield fetch(_0x3d5cba, {
        method: _0x27b3ee.method || "GET",
        headers: __spreadValues(__spreadValues({}, API_HEADERS), _0x27b3ee.headers),
        body: _0x27b3ee.body
      });
      if (!_0x1c6c59.ok) {
        throw new Error("HTTP " + _0x1c6c59.status + ": " + _0x1c6c59.statusText);
      }
      return _0x1c6c59;
    } catch (_0x1cd416) {
      console.error("[Castle] Request failed for " + _0x3d5cba + ": " + _0x1cd416.message);
      throw _0x1cd416;
    }
  });
}
function extractCipherFromResponse(_0x409352) {
  return __async(this, null, function* () {
    const _0x3f740d = yield _0x409352.text();
    const _0x4fa311 = _0x3f740d.trim();
    if (!_0x4fa311) {
      throw new Error("Empty response");
    }
    try {
      const _0x2dc537 = JSON.parse(_0x4fa311);
      if (_0x2dc537 && _0x2dc537.data && typeof _0x2dc537.data === "string") {
        return _0x2dc537.data.trim();
      }
    } catch (_0x49255b) {}
    return _0x4fa311;
  });
}
function extractDataBlock(_0x5c1776) {
  if (_0x5c1776 && _0x5c1776.data && typeof _0x5c1776.data === "object") {
    return _0x5c1776.data;
  }
  return _0x5c1776 || {};
}
function getTMDBDetails(_0x45bec2, _0xd6d16b) {
  return __async(this, null, function* () {
    const _0x1fa830 = _0xd6d16b === "tv" ? "tv" : "movie";
    const _0x4e7160 = TMDB_BASE_URL + "/" + _0x1fa830 + "/" + _0x45bec2 + "?api_key=" + TMDB_API_KEY + "&append_to_response=external_ids";
    const _0x220bdb = yield makeRequest(_0x4e7160);
    const _0x2565cd = yield _0x220bdb.json();
    const _0xfa7224 = _0xd6d16b === "tv" ? _0x2565cd.name : _0x2565cd.title;
    const _0x23eea7 = _0xd6d16b === "tv" ? _0x2565cd.first_air_date : _0x2565cd.release_date;
    const _0x451860 = _0x23eea7 ? parseInt(_0x23eea7.split("-")[0]) : null;
    return {
      title: _0xfa7224,
      year: _0x451860,
      tmdbId: _0x45bec2,
      seasons: _0xd6d16b === "tv" && Array.isArray(_0x2565cd.seasons) ? _0x2565cd.seasons : []
    };
  });
}
function decryptCastle(_0xc6ebf1, _0x4830a9) {
  return __async(this, null, function* () {
    console.log("[Castle] Starting local AES-CBC decryption...");
    try {
      const _0x124330 = require("crypto-js");
      if (typeof __crypto_aes_decrypt_raw !== "undefined") {
        const _0x23174d = _0x124330.AES.decrypt;
        _0x124330.AES.decrypt = function (_0xee5ebe, _0xdc47ba, _0x350562) {
          try {
            const _0xe2ca99 = _0x56fed0 => {
              const _0x4f63a2 = new Uint8Array(_0x56fed0.sigBytes);
              for (let _0x3866bd = 0; _0x3866bd < _0x56fed0.sigBytes; _0x3866bd++) {
                _0x4f63a2[_0x3866bd] = _0x56fed0.words[_0x3866bd >>> 2] >>> 24 - _0x3866bd % 4 * 8 & 255;
              }
              return _0x4f63a2;
            };
            const _0x2a1521 = _0x36e655 => {
              if (_0x36e655 instanceof Uint8Array) {
                return _0x36e655;
              }
              if (_0x36e655 instanceof ArrayBuffer) {
                return new Uint8Array(_0x36e655);
              }
              if (_0x36e655 && typeof _0x36e655.length === "number") {
                return new Uint8Array(Array.prototype.slice.call(_0x36e655));
              }
              return new Uint8Array(0);
            };
            const _0x5d8830 = typeof _0xee5ebe === "string" ? new Uint8Array(Array.from(atob(_0xee5ebe), _0x42cb6d => _0x42cb6d.charCodeAt(0))) : _0xee5ebe.ciphertext ? _0xe2ca99(_0xee5ebe.ciphertext) : _0x2a1521(_0xee5ebe);
            const _0x300d1d = _0xe2ca99(_0xdc47ba);
            const _0x25e833 = _0x350562 && _0x350562.iv ? _0xe2ca99(_0x350562.iv) : new Uint8Array(0);
            const _0x37b488 = _0x350562 && _0x350562.mode || "AES-CBC";
            const _0x155c77 = typeof Int8Array !== "undefined" ? new Int8Array(_0x300d1d.buffer) : _0x300d1d;
            const _0x579db0 = typeof Int8Array !== "undefined" ? new Int8Array(_0x25e833.buffer) : _0x25e833;
            const _0x2d2b32 = typeof Int8Array !== "undefined" ? new Int8Array(_0x5d8830.buffer) : _0x5d8830;
            const _0x5ba30d = __crypto_aes_decrypt_raw(_0x37b488, _0x155c77, _0x579db0, _0x2d2b32);
            const _0xd18d9e = new TextDecoder().decode(_0x5ba30d);
            return {
              toString: function () {
                return _0xd18d9e;
              }
            };
          } catch (_0xe309ac) {
            console.error("[Castle JNI Patch] Decrypt failed, falling back:", _0xe309ac);
            return _0x23174d.call(_0x124330.AES, _0xee5ebe, _0xdc47ba, _0x350562);
          }
        };
      }
      const _0x227260 = "T!BgJB";
      const _0x482d9c = _0x124330.enc.Base64.parse(_0x4830a9);
      const _0x1339d3 = _0x124330.enc.Utf8.parse(_0x227260);
      const _0xd52821 = _0x482d9c.concat(_0x1339d3);
      let _0x59f612;
      if (_0xd52821.sigBytes < 16) {
        const _0x129518 = _0x124330.lib.WordArray.create(new Array(16 - _0xd52821.sigBytes).fill(0));
        _0x59f612 = _0xd52821.concat(_0x129518);
      } else if (_0xd52821.sigBytes > 16) {
        _0x59f612 = _0x124330.lib.WordArray.create(_0xd52821.words.slice(0, 4), 16);
      } else {
        _0x59f612 = _0xd52821;
      }
      const _0x305fbb = _0x59f612;
      const _0x165e51 = _0x124330.AES.decrypt(_0xc6ebf1, _0x59f612, {
        iv: _0x305fbb,
        mode: _0x124330.mode.CBC,
        padding: _0x124330.pad.Pkcs7
      });
      const _0x3adb8e = _0x165e51.toString(_0x124330.enc.Utf8);
      if (!_0x3adb8e) {
        throw new Error("Decryption resulted in empty string (possible key/IV mismatch)");
      }
      console.log("[Castle] Local decryption successful");
      return _0x3adb8e;
    } catch (_0x282f45) {
      console.error("[Castle] Local decryption failed: " + _0x282f45.message);
      throw _0x282f45;
    }
  });
}
function getSecurityKey() {
  return __async(this, null, function* () {
    console.log("[Castle] Fetching security key...");
    const _0xcc4799 = CASTLE_BASE + "/v0.1/system/getSecurityKey/1?channel=" + CHANNEL + "&clientType=" + CLIENT + "&lang=" + LANG;
    const _0x25d0a0 = yield makeRequest(_0xcc4799);
    const _0x5985bc = yield _0x25d0a0.json();
    if (_0x5985bc.code !== 200 || !_0x5985bc.data) {
      throw new Error("Security key API error: " + JSON.stringify(_0x5985bc));
    }
    console.log("[Castle] Security key obtained");
    return _0x5985bc.data;
  });
}
function searchCastle(_0x1a0a07, _0x15b1e2, _0x560f28 = 1, _0x208034 = 30) {
  return __async(this, null, function* () {
    console.log("[Castle] Searching for: " + _0x15b1e2);
    const _0x4a939a = new URLSearchParams({
      channel: CHANNEL,
      clientType: CLIENT,
      keyword: _0x15b1e2,
      lang: LANG,
      mode: "1",
      packageName: PKG,
      page: _0x560f28.toString(),
      size: _0x208034.toString()
    });
    const _0x1cc3db = CASTLE_BASE + "/film-api/v1.1.0/movie/searchByKeyword?" + _0x4a939a.toString();
    const _0x20be66 = yield makeRequest(_0x1cc3db);
    const _0xd7a2bd = yield extractCipherFromResponse(_0x20be66);
    const _0x703ccd = yield decryptCastle(_0xd7a2bd, _0x1a0a07);
    return JSON.parse(_0x703ccd);
  });
}
function getDetails(_0x1b40c9, _0x33dbe1) {
  return __async(this, null, function* () {
    console.log("[Castle] Fetching details for movieId: " + _0x33dbe1);
    const _0x588fee = CASTLE_BASE + "/film-api/v1.9.9/movie?channel=" + CHANNEL + "&clientType=" + CLIENT + "&lang=" + LANG + "&movieId=" + _0x33dbe1 + "&packageName=" + PKG;
    const _0x2289e0 = yield makeRequest(_0x588fee);
    const _0x2865b4 = yield extractCipherFromResponse(_0x2289e0);
    const _0x217860 = yield decryptCastle(_0x2865b4, _0x1b40c9);
    return JSON.parse(_0x217860);
  });
}
function getVideoV1(_0x5db07e, _0x5e010, _0x5b503c, _0x39cb02, _0x52da17 = 2) {
  return __async(this, null, function* () {
    console.log("[Castle] Fetching video (v1) for movieId: " + _0x5e010 + ", languageId: " + _0x39cb02);
    const _0x4153b9 = CASTLE_BASE + "/film-api/v2.0.1/movie/getVideo2?clientType=" + CLIENT + "&packageName=" + PKG + "&channel=" + CHANNEL + "&lang=" + LANG;
    const _0x1eb498 = {
      mode: "1",
      appMarket: "GuanWang",
      clientType: CLIENT,
      woolUser: "false",
      apkSignKey: "ED0955EB04E67A1D9F3305B95454FED485261475",
      androidVersion: "13",
      movieId: _0x5e010.toString(),
      episodeId: _0x5b503c.toString(),
      languageId: _0x39cb02.toString(),
      isNewUser: "true",
      resolution: _0x52da17.toString(),
      packageName: PKG
    };
    const _0x10b03a = yield makeRequest(_0x4153b9, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(_0x1eb498)
    });
    const _0x3b5806 = yield extractCipherFromResponse(_0x10b03a);
    const _0x3545cc = yield decryptCastle(_0x3b5806, _0x5db07e);
    return JSON.parse(_0x3545cc);
  });
}
function getVideo2(_0x13e2e0, _0x4e860c, _0x1b29ed, _0x12b2eb = 2) {
  return __async(this, null, function* () {
    console.log("[Castle] Fetching video (v2) for movieId: " + _0x4e860c + ", episodeId: " + _0x1b29ed);
    const _0x492b01 = CASTLE_BASE + "/film-api/v2.0.1/movie/getVideo2?clientType=" + CLIENT + "&packageName=" + PKG + "&channel=" + CHANNEL + "&lang=" + LANG;
    const _0x2bbf47 = {
      mode: "1",
      appMarket: "GuanWang",
      clientType: CLIENT,
      woolUser: "false",
      apkSignKey: "ED0955EB04E67A1D9F3305B95454FED485261475",
      androidVersion: "13",
      movieId: _0x4e860c.toString(),
      episodeId: _0x1b29ed.toString(),
      isNewUser: "true",
      resolution: _0x12b2eb.toString(),
      packageName: PKG
    };
    const _0x334736 = yield makeRequest(_0x492b01, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(_0x2bbf47)
    });
    const _0x891bc9 = yield extractCipherFromResponse(_0x334736);
    const _0x33520e = yield decryptCastle(_0x891bc9, _0x13e2e0);
    return JSON.parse(_0x33520e);
  });
}
function getQualityValue(_0x2ea31c) {
  if (!_0x2ea31c) {
    return 0;
  }
  const _0x4f5e3d = _0x2ea31c.toString().toLowerCase().replace(/^(sd|hd|fhd|uhd|4k)\s*/i, "").replace(/p$/, "").trim();
  const _0x28cc18 = {
    "4k": 2160,
    "2160": 2160,
    "1440": 1440,
    "1080": 1080,
    "720": 720,
    "480": 480,
    "360": 360,
    "240": 240
  };
  if (_0x28cc18[_0x4f5e3d]) {
    return _0x28cc18[_0x4f5e3d];
  }
  const _0x3c9cf9 = parseInt(_0x4f5e3d);
  if (!isNaN(_0x3c9cf9) && _0x3c9cf9 > 0) {
    return _0x3c9cf9;
  }
  return 0;
}
function formatSize(_0x2ca7d8) {
  if (typeof _0x2ca7d8 !== "number" || _0x2ca7d8 <= 0) {
    return "Unknown";
  }
  if (_0x2ca7d8 > 1000000000) {
    return (_0x2ca7d8 / 1000000000).toFixed(2) + " GB";
  }
  return (_0x2ca7d8 / 1000000).toFixed(0) + " MB";
}
function resolutionToQuality(_0x4bfeef) {
  const _0x2d7fe4 = {
    1: "480p",
    2: "720p",
    3: "1080p"
  };
  return _0x2d7fe4[_0x4bfeef] || _0x4bfeef + "p";
}
function processVideoResponse(_0x51d20f, _0x73c86a, _0x29525d, _0x2a9997, _0xc0905c, _0x463154) {
  const _0x4a3539 = [];
  const _0x5df573 = extractDataBlock(_0x51d20f);
  const _0x4355a9 = _0x5df573.videoUrl;
  if (!_0x4355a9) {
    console.log("[Castle] No videoUrl found in response");
    return _0x4a3539;
  }
  const _0x18d63b = [];
  if (_0x5df573.subtitles && Array.isArray(_0x5df573.subtitles)) {
    _0x5df573.subtitles.forEach(_0x6fb016 => {
      if (_0x6fb016.url) {
        _0x18d63b.push({
          url: _0x6fb016.url,
          language: _0x6fb016.abbreviate || "Unknown",
          name: _0x6fb016.title || _0x6fb016.abbreviate || "Unknown",
          headers: PLAYBACK_HEADERS
        });
      }
    });
  }
  let _0x1e4135 = _0x73c86a.title || "Unknown";
  if (_0x73c86a.year) {
    _0x1e4135 += " (" + _0x73c86a.year + ")";
  }
  if (_0x29525d && _0x2a9997) {
    _0x1e4135 = _0x73c86a.title + " S" + String(_0x29525d).padStart(2, "0") + "E" + String(_0x2a9997).padStart(2, "0");
  }
  const _0x36522a = resolutionToQuality(_0xc0905c);
  if (_0x5df573.videos && Array.isArray(_0x5df573.videos)) {
    const seenUrls = new Set();
    for (const _0x2adc37 of _0x5df573.videos) {
      // "Shared" responses repeat one URL under every resolution label; keep one entry
      // and label it from the rendition in the path (e.g. .../720/index_287.m3u8).
      const videoUrl = _0x2adc37.url || _0x4355a9;
      if (seenUrls.has(videoUrl)) {
        continue;
      }
      seenUrls.add(videoUrl);
      let _0x40004a = String(_0x2adc37.resolutionDescription || _0x2adc37.resolution || _0x36522a);
      _0x40004a = _0x40004a.replace(/^(SD|HD|FHD)\s+/i, "");
      const pathRes = videoUrl.match(/\/(2160|1440|1080|720|480|360)\/index[^/]*\.m3u8/);
      if (pathRes) {
        _0x40004a = pathRes[1] + "P";
      }
      const _0x57d84b = _0x463154 ? "Castle " + _0x463154 + " - " + _0x40004a : "Castle - " + _0x40004a;
      _0x4a3539.push({
        name: _0x57d84b,
        title: _0x1e4135,
        url: _0x2adc37.url || _0x4355a9,
        quality: _0x40004a,
        size: formatSize(_0x2adc37.size),
        headers: PLAYBACK_HEADERS,
        provider: "castle",
        subtitles: _0x18d63b
      });
    }
  } else {
    const _0x23119a = _0x463154 ? "Castle " + _0x463154 + " - " + _0x36522a : "Castle - " + _0x36522a;
    _0x4a3539.push({
      name: _0x23119a,
      title: _0x1e4135,
      url: _0x4355a9,
      quality: _0x36522a,
      size: formatSize(_0x5df573.size),
      headers: PLAYBACK_HEADERS,
      provider: "castle",
      subtitles: _0x18d63b
    });
  }
  return _0x4a3539;
}
function castleEpisodeNumberCandidates(tmdbInfo, seasonNumber, episodeNumber, seasonSpecificDetails = false) {
  const season = Number(seasonNumber);
  const episode = Number(episodeNumber);
  if (!Number.isInteger(season) || !Number.isInteger(episode) || season < 0 || episode < 0) {
    return new Set();
  }
  if (seasonSpecificDetails) {
    return new Set([episode]);
  }
  const seasons = tmdbInfo && Array.isArray(tmdbInfo.seasons) ? tmdbInfo.seasons : [];
  const offset = seasons.filter(item => Number(item.season_number) > 0 && Number(item.season_number) < season).reduce((sum, item) => sum + (Number(item.episode_count) || 0), 0);
  return new Set([offset + episode]);
}
function castleNumber(value) {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }
  const match = String(value == null ? "" : value).match(/\d+/);
  if (match) {
    return Number(match[0]);
  } else {
    return null;
  }
}
function selectCastleEpisode(episodes, seasonNumber, episodeNumber, tmdbInfo, seasonSpecificDetails = false) {
  if (!Array.isArray(episodes)) {
    return null;
  }
  const season = Number(seasonNumber);
  const episode = Number(episodeNumber);
  const seasonField = row => row.season_number ?? row.season ?? row.s;
  const episodeField = row => row.episode_number ?? row.episode ?? row.ep ?? row.number;
  const rowsWithSeason = episodes.filter(row => row && seasonField(row) != null && seasonField(row) !== "");
  let matches;
  if (rowsWithSeason.length > 0) {
    matches = rowsWithSeason.filter(row => castleNumber(seasonField(row)) === season && castleNumber(episodeField(row)) === episode);
  } else {
    const candidates = castleEpisodeNumberCandidates(tmdbInfo, season, episode, seasonSpecificDetails);
    matches = episodes.filter(row => row && candidates.has(castleNumber(episodeField(row))));
  }
  if (matches.length === 1) {
    return matches[0];
  } else {
    return null;
  }
}
function normalizeCastleTitle(value) {
  return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}
function castleYear(value) {
  if (typeof value === "number" && Number.isInteger(value) && value >= 1800 && value <= 2200) {
    return value;
  }
  // Castle search rows carry `publishTime` as an epoch timestamp (ms, sometimes s).
  // Without this every row had year=null, so titles with remakes (e.g. Fight Club 1999
  // vs 2023) were rejected as ambiguous.
  const numeric = typeof value === "number" ? value : /^\d{9,13}$/.test(String(value || "").trim()) ? Number(value) : null;
  if (numeric !== null && numeric > 1e8) {
    const ms = numeric < 1e11 ? numeric * 1000 : numeric;
    const y = new Date(ms).getUTCFullYear();
    if (y >= 1800 && y <= 2200) {
      return y;
    }
  }
  const match = String(value || "").match(/\b(?:18|19|20|21)\d{2}\b/);
  if (match) {
    return Number(match[0]);
  } else {
    return null;
  }
}
function selectCastleSearchResult(rows, title, expectedYear, acceptYears) {
  if (!Array.isArray(rows)) {
    return null;
  }
  const expected = normalizeCastleTitle(title);
  if (!expected) {
    return null;
  }
  const exact = rows.filter(item => item && [item.title, item.name].some(value => normalizeCastleTitle(value) === expected));
  if (exact.length === 0) {
    return null;
  }
  const getRowYear = item => castleYear(item.year ?? item.release_year ?? item.releaseYear ?? item.releaseDate ?? item.release_date ?? item.airDate ?? item.air_date ?? item.publishTime ?? item.first_air_date);
  const year = castleYear(expectedYear);
  if (year === null) {
    if (exact.length === 1) {
      return exact[0];
    } else {
      return null;
    }
  }
  const matchingYear = exact.filter(item => getRowYear(item) === year);
  if (matchingYear.length === 1) {
    return matchingYear[0];
  }
  if (matchingYear.length > 1) {
    return null;
  }
  // publishTime can be off by a year from the TMDB release date (festival vs. wide release).
  const nearYear = exact.filter(item => {
    const y = getRowYear(item);
    return y !== null && Math.abs(y - year) === 1;
  });
  if (nearYear.length === 1) {
    return nearYear[0];
  }
  // Series rows are dated by their latest season, so accept any TMDB season air year.
  if (Array.isArray(acceptYears) && acceptYears.length) {
    const seasonYear = exact.filter(item => acceptYears.indexOf(getRowYear(item)) !== -1);
    if (seasonYear.length === 1) {
      return seasonYear[0];
    }
  }
  const withoutYear = exact.filter(item => getRowYear(item) === null);
  if (exact.length === 1 && withoutYear.length === 1) {
    return withoutYear[0];
  } else {
    return null;
  }
}
async function findCastleMovieId(securityKey, tmdbInfo) {
  const title = String(tmdbInfo && tmdbInfo.title || "").trim();
  if (!title) {
    throw new Error("Castle requires an exact TMDB title");
  }
  const searchTerm = tmdbInfo.year ? title + " " + tmdbInfo.year : title;
  const searchResult = await searchCastle(securityKey, searchTerm);
  const data = extractDataBlock(searchResult);
  const rows = Array.isArray(data && data.rows) ? data.rows : [];
  const seasonYears = (tmdbInfo.seasons || []).map(s => castleYear(s && s.air_date)).filter(y => y !== null);
  const item = selectCastleSearchResult(rows, title, tmdbInfo.year, seasonYears);
  if (!item) {
    throw new Error(rows.length === 0 ? "No exact Castle title match found" : "Castle returned ambiguous or mismatched exact-title matches; refusing to guess a series");
  }
  const id = item.id || item.redirectId || item.redirectIdStr;
  if (!id) {
    throw new Error("Exact Castle result has no content ID");
  }
  console.log("[Castle] Exact title match: " + (item.title || item.name) + " (id: " + id + ")");
  return String(id);
}
function getStreams(_0x4e2678, _0x308ce5, _0x4360e6, _0x3a120a) {
  return __async(this, null, function* () {
    console.log("[Castle] Starting extraction for TMDB ID: " + _0x4e2678 + ", Type: " + _0x308ce5 + (_0x308ce5 === "tv" ? ", S:" + _0x4360e6 + "E:" + _0x3a120a : ""));
    try {
      const _0x49acb1 = yield getTMDBDetails(_0x4e2678, _0x308ce5);
      console.log("[Castle] TMDB Info: \"" + _0x49acb1.title + "\" (" + (_0x49acb1.year || "N/A") + ")");
      const _0x3a9a82 = yield getSecurityKey();
      const _0xc7ae78 = yield findCastleMovieId(_0x3a9a82, _0x49acb1);
      let _0x581633 = yield getDetails(_0x3a9a82, _0xc7ae78);
      let _0x53456a = _0xc7ae78;
      if (_0x308ce5 === "tv" && _0x4360e6 && _0x3a120a) {
        const _0x31bf4c = extractDataBlock(_0x581633);
        const _0x49de5f = _0x31bf4c.seasons || [];
        const _0x28e6b7 = _0x49de5f.find(_0x2fba64 => _0x2fba64.number === _0x4360e6);
        if (_0x28e6b7 && _0x28e6b7.movieId && _0x28e6b7.movieId !== _0xc7ae78) {
          console.log("[Castle] Fetching season " + _0x4360e6 + " details...");
          _0x581633 = yield getDetails(_0x3a9a82, _0x28e6b7.movieId.toString());
          _0x53456a = _0x28e6b7.movieId.toString();
        }
      }
      const _0x28285a = extractDataBlock(_0x581633);
      const _0x5a3185 = _0x28285a.episodes || [];
      let _0x278ae7 = null;
      if (_0x308ce5 === "tv" && _0x4360e6 && _0x3a120a) {
        const _0x3a26a4 = selectCastleEpisode(_0x5a3185, _0x4360e6, _0x3a120a, _0x49acb1, _0x53456a !== _0xc7ae78);
        if (_0x3a26a4 && _0x3a26a4.id) {
          _0x278ae7 = _0x3a26a4.id.toString();
        }
      } else if (_0x5a3185.length > 0) {
        _0x278ae7 = _0x5a3185[0].id.toString();
      }
      if (!_0x278ae7) {
        throw new Error("Could not find episode ID");
      }
      const _0x32e04c = _0x5a3185.find(_0x5b0c72 => _0x5b0c72.id.toString() === _0x278ae7);
      const _0x568af5 = _0x32e04c && _0x32e04c.tracks || [];
      const _0x5e477c = 2;
      const _0xcfb5e5 = [];
      for (const _0x26219c of _0x568af5) {
        const _0x47f944 = _0x26219c.languageName || _0x26219c.abbreviate || "Unknown";
        if (_0x26219c.existIndividualVideo && _0x26219c.languageId) {
          try {
            console.log("[Castle] Fetching " + _0x47f944 + " (languageId: " + _0x26219c.languageId + ")");
            const _0x133c6 = yield getVideoV1(_0x3a9a82, _0x53456a, _0x278ae7, _0x26219c.languageId, _0x5e477c);
            const _0x31a517 = processVideoResponse(_0x133c6, _0x49acb1, _0x4360e6, _0x3a120a, _0x5e477c, "[" + _0x47f944 + "]");
            if (_0x31a517.length > 0) {
              console.log("[Castle] ✅ " + _0x47f944 + ": Found " + _0x31a517.length + " streams");
              _0xcfb5e5.push(..._0x31a517);
            }
          } catch (_0x524520) {
            console.log("[Castle] ⚠️ " + _0x47f944 + ": Failed - " + _0x524520.message);
          }
        }
      }
      if (_0xcfb5e5.length === 0) {
        console.log("[Castle] Falling back to shared stream (v2)");
        const _0x4916cb = yield getVideo2(_0x3a9a82, _0x53456a, _0x278ae7, _0x5e477c);
        const _0x5306a6 = processVideoResponse(_0x4916cb, _0x49acb1, _0x4360e6, _0x3a120a, _0x5e477c, "[Shared]");
        _0xcfb5e5.push(..._0x5306a6);
      }
      _0xcfb5e5.sort((_0x10ef39, _0x38ac31) => getQualityValue(_0x38ac31.quality) - getQualityValue(_0x10ef39.quality));
      console.log("[Castle] Total streams found: " + _0xcfb5e5.length);
      return _0xcfb5e5;
    } catch (_0x90f7a8) {
      console.error("[Castle] Error: " + _0x90f7a8.message);
      return [];
    }
  });
}
module.exports = {
  getStreams: getStreams,
  selectCastleSearchResult: selectCastleSearchResult,
  selectCastleEpisode: selectCastleEpisode
};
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
