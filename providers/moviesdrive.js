var __defProp = Object.defineProperty;
var __defProps = Object.defineProperties;
var __getOwnPropDescs = Object.getOwnPropertyDescriptors;
var __getOwnPropSymbols = Object.getOwnPropertySymbols;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __propIsEnum = Object.prototype.propertyIsEnumerable;
var __defNormalProp = (_0x2ee21e, _0x9cbb11, _0x1207f5) => _0x9cbb11 in _0x2ee21e ? __defProp(_0x2ee21e, _0x9cbb11, {
  enumerable: true,
  configurable: true,
  writable: true,
  value: _0x1207f5
}) : _0x2ee21e[_0x9cbb11] = _0x1207f5;
var __spreadValues = (_0x480f16, _0x1472e7) => {
  for (var _0xe3415d in _0x1472e7 ||= {}) {
    if (__hasOwnProp.call(_0x1472e7, _0xe3415d)) {
      __defNormalProp(_0x480f16, _0xe3415d, _0x1472e7[_0xe3415d]);
    }
  }
  if (__getOwnPropSymbols) {
    for (var _0xe3415d of __getOwnPropSymbols(_0x1472e7)) {
      if (__propIsEnum.call(_0x1472e7, _0xe3415d)) {
        __defNormalProp(_0x480f16, _0xe3415d, _0x1472e7[_0xe3415d]);
      }
    }
  }
  return _0x480f16;
};
var __spreadProps = (_0x4e6c84, _0x3807c1) => __defProps(_0x4e6c84, __getOwnPropDescs(_0x3807c1));
var __async = (_0x5b3bff, _0x2e179d, _0x1b79c8) => {
  return new Promise((_0xf8680c, _0x315523) => {
    var _0x5d0b89 = _0xae726 => {
      try {
        _0x502c30(_0x1b79c8.next(_0xae726));
      } catch (_0x1611a9) {
        _0x315523(_0x1611a9);
      }
    };
    var _0x2bc555 = _0x73e0dd => {
      try {
        _0x502c30(_0x1b79c8.throw(_0x73e0dd));
      } catch (_0x21f7af) {
        _0x315523(_0x21f7af);
      }
    };
    var _0x502c30 = _0x2e42b7 => _0x2e42b7.done ? _0xf8680c(_0x2e42b7.value) : Promise.resolve(_0x2e42b7.value).then(_0x5d0b89, _0x2bc555);
    _0x502c30((_0x1b79c8 = _0x1b79c8.apply(_0x5b3bff, _0x2e179d)).next());
  });
};
var PROVIDER_NAME = "MoviesDrive";
var MAIN_URL = "https://new5.moviesdrive.cyou";
var DOMAIN_LIST_URLS = ["https://raw.githubusercontent.com/phisher98/TVVVV/refs/heads/main/domains.json", "https://raw.githubusercontent.com/SaurabhKaperwan/Utils/refs/heads/main/urls.json"];
var domainResolvedAt = 0;
var ARCHIVE_DOMAIN = "https://mdrive.lol";
var TMDB_KEY = "439c478a771f35c05022f9feabcca01c";
var MOBILE_UAS = ["Mozilla/5.0 (Linux; Android 14; Pixel 8 Pro) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36", "Mozilla/5.0 (Linux; Android 13; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/116.0.0.0 Mobile Safari/537.36", "Mozilla/5.0 (Linux; Android 12; Pixel 6) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/115.0.0.0 Mobile Safari/537.36", "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1", "Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1"];
function getHeaders(_0x1fa484) {
  var _0x35ba14 = MOBILE_UAS[Math.floor(Math.random() * MOBILE_UAS.length)];
  var _0x310ec5 = {
    "User-Agent": _0x35ba14,
    "Accept-Language": "en-US,en;q=0.9"
  };
  if (_0x1fa484) {
    for (var _0x2f2f4c in _0x1fa484) {
      _0x310ec5[_0x2f2f4c] = _0x1fa484[_0x2f2f4c];
    }
  }
  return _0x310ec5;
}
function log(_0x3cb9e7) {
  console.log("[" + PROVIDER_NAME + "] " + _0x3cb9e7);
}
function err(_0x18c6cf) {
  console.error("[" + PROVIDER_NAME + "] " + _0x18c6cf);
}
function fetchText(_0x4a2beb, _0x4a517c, _0x182d6b) {
  return __async(this, null, function* () {
    _0x182d6b = _0x182d6b || 12000;
    try {
      var _0x5550da = null;
      if (typeof AbortSignal !== "undefined" && AbortSignal.timeout) {
        _0x5550da = AbortSignal.timeout(_0x182d6b);
      }
      var _0x75441b = getHeaders(_0x4a517c && _0x4a517c.headers ? null : null);
      if (_0x4a517c && _0x4a517c.headers) {
        for (var _0x2c2958 in _0x4a517c.headers) {
          _0x75441b[_0x2c2958] = _0x4a517c.headers[_0x2c2958];
        }
      }
      var _0x51d043 = __spreadProps(__spreadValues({}, _0x4a517c || {}), {
        headers: _0x75441b
      });
      if (_0x5550da) {
        _0x51d043.signal = _0x5550da;
      }
      var _0x2c299f = fetch(_0x4a2beb, _0x51d043);
      var _0xa41b62 = new Promise(function (_0x447005, _0x1588cb) {
        setTimeout(function () {
          _0x1588cb(new Error("Timeout " + _0x182d6b + "ms"));
        }, _0x182d6b);
      });
      var _0x123a31 = yield Promise.race([_0x2c299f, _0xa41b62]);
      if (_0x123a31.ok) {
        return yield _0x123a31.text();
      }
      return null;
    } catch (_0x377295) {
      err("fetch: " + _0x4a2beb.substring(0, 80) + " -> " + (_0x377295.message || ""));
      return null;
    }
  });
}
function fetchJson(_0xffb6b2, _0x51b88a, _0x58db60) {
  return __async(this, null, function* () {
    var _0x55378f = yield fetchText(_0xffb6b2, _0x51b88a, _0x58db60);
    if (!_0x55378f) {
      return null;
    }
    try {
      return JSON.parse(_0x55378f);
    } catch (_0x3aaa54) {
      return null;
    }
  });
}
function parseQuality(_0x207a50) {
  var _0x142729 = String(_0x207a50 || "");
  var _0x5975bf = _0x142729.match(/(2160|1080|720|480)\s*P/i);
  if (_0x5975bf) {
    return _0x5975bf[1] + "p";
  }
  if (/4K|UHD/i.test(_0x142729)) {
    return "2160p";
  }
  if (/1440|2K/i.test(_0x142729)) {
    return "1440p";
  }
  return "HD";
}
function extractSiteTitle(_0xfd352a) {
  var _0x43b673 = _0xfd352a.match(/<title>(.*?)<\/title>/i);
  if (!_0x43b673) {
    return "";
  }
  var _0xb07637 = _0x43b673[1];
  var _0x2c6147 = _0xb07637.match(/Download\s+(.+?)\s+(?:In HD Free|Free Download)/i);
  if (_0x2c6147) {
    return _0x2c6147[1].trim();
  }
  var _0x2fb326 = _0xb07637.replace(/^(?:Download\s+)?/, "");
  _0x2fb326 = _0x2fb326.replace(/\s+(?:\d{3,4}p\b|4K\b|WEB-DL\b|BluRay\b|HDTV\b|x26[45]\b|HEVC\b|SDR\b|HDR\b|DD\d|DDP\d|Hindi|English|Dual\s*Audio|ESubs?)\b.*$/i, "");
  _0x2fb326 = _0x2fb326.replace(/\s*[-–|]\s*\w*\s*$/i, "").trim();
  _0x2fb326 = _0x2fb326.replace(/&#8211;/g, "–");
  return _0x2fb326 || _0xb07637;
}
function isStrictMatch(_0x26f314, _0x1f74c1, _0x1b5d95, _0xec578d) {
  if (!_0x26f314 || !_0x1b5d95) {
    return false;
  }
  var _0xe750e6 = _0x26f314.toLowerCase().replace(/[^a-z0-9\s]/g, " ").trim().replace(/\s+/g, " ");
  var _0x518fa5 = _0x1b5d95.toLowerCase().replace(/download\s*/g, "").replace(/[^a-z0-9\s]/g, " ").trim().replace(/\s+/g, " ");
  // Title must lead the post title ("Raat Jawan Hai" must not match "Jawan").
  if (_0x518fa5 !== _0xe750e6 && _0x518fa5.indexOf(_0xe750e6 + " ") !== 0) {
    return false;
  }
  if (_0x1f74c1 && _0xec578d) {
    var _0x1dd326 = parseInt(_0x1f74c1);
    var _0x3b4e25 = parseInt(_0xec578d);
    if (!isNaN(_0x1dd326) && !isNaN(_0x3b4e25) && Math.abs(_0x1dd326 - _0x3b4e25) > 1) {
      return false;
    }
  }
  return true;
}
function extractSeasonHtml(_0x3873ce, _0x4bd46b) {
  if (!_0x3873ce || _0x4bd46b == null) {
    return _0x3873ce;
  }
  var _0x3b2f35 = new RegExp("(<h[1-6][^>]*>|<strong[^>]*>|<span[^>]*>)[\\s\\S]{0,100}?(?:Season|Saison|Staffel)\\s*0*(\\d+)\\b(?!\\s*[-–+&])", "gi");
  var _0x3efe2d;
  var _0x3849fe = [];
  while ((_0x3efe2d = _0x3b2f35.exec(_0x3873ce)) !== null) {
    _0x3849fe.push({
      index: _0x3efe2d.index,
      season: parseInt(_0x3efe2d[2])
    });
  }
  var _0x5cc307 = -1;
  var _0x2636ef = -1;
  for (var _0x841ba2 = 0; _0x841ba2 < _0x3849fe.length; _0x841ba2++) {
    if (_0x3849fe[_0x841ba2].season === _0x4bd46b) {
      if (_0x5cc307 === -1) {
        _0x5cc307 = _0x841ba2;
      }
    } else {
      _0x2636ef = _0x841ba2;
    }
  }
  if (_0x5cc307 === -1) {
    var _0x56ee7a = new RegExp("(<h[1-6][^>]*>|<strong[^>]*>).*?(?:Season|Saison|Staffel)\\s*0*(\\d+)\\s*[-–]\\s*0*(\\d+)", "gi");
    var _0x3a5bde;
    var _0x189f10 = -1;
    while ((_0x3a5bde = _0x56ee7a.exec(_0x3873ce)) !== null) {
      if (_0x4bd46b >= parseInt(_0x3a5bde[2]) && _0x4bd46b <= parseInt(_0x3a5bde[3])) {
        _0x189f10 = _0x3a5bde.index;
        break;
      }
    }
    if (_0x189f10 !== -1) {
      return _0x3873ce.substring(_0x189f10);
    }
    return null;
  }
  var _0x51ced9 = _0x3849fe[_0x5cc307].index;
  if (_0x2636ef > _0x5cc307) {
    for (var _0x145519 = 0; _0x145519 < _0x3849fe.length; _0x145519++) {
      if (_0x3849fe[_0x145519].season === _0x4bd46b && _0x145519 > _0x2636ef) {
        _0x51ced9 = _0x3849fe[_0x145519].index;
        break;
      }
    }
  }
  var _0x487c89 = _0x3873ce.length;
  for (var _0x145519 = 0; _0x145519 < _0x3849fe.length; _0x145519++) {
    if (_0x3849fe[_0x145519].index > _0x51ced9 && _0x3849fe[_0x145519].season !== _0x4bd46b) {
      _0x487c89 = _0x3849fe[_0x145519].index;
      break;
    }
  }
  return _0x3873ce.substring(_0x51ced9, _0x487c89);
}
function getMedia(_0xbb6318, _0xe738c6) {
  return __async(this, null, function* () {
    var _0x428675 = String(_0xbb6318 || "").trim();
    var _0x170e1a = _0x428675.indexOf("tt") === 0;
    var _0x31bb27 = _0xe738c6 === "tv" || _0xe738c6 === "series" ? "tv" : "movie";
    try {
      if (_0x170e1a) {
        var _0x2d7bba = yield fetchJson("https://api.themoviedb.org/3/find/" + _0x428675 + "?api_key=" + TMDB_KEY + "&external_source=imdb_id", {}, 10000);
        var _0x433f9e = _0x2d7bba ? _0x31bb27 === "tv" ? _0x2d7bba.tv_results : _0x2d7bba.movie_results : null;
        if (_0x433f9e && _0x433f9e.length > 0) {
          var _0xbf5684 = _0x433f9e[0];
          return {
            title: _0x31bb27 === "tv" ? _0xbf5684.name : _0xbf5684.title,
            year: (_0xbf5684.first_air_date || _0xbf5684.release_date || "").split("-")[0],
            imdb: _0x428675
          };
        }
      } else {
        var _0x2d7bba = yield fetchJson("https://api.themoviedb.org/3/" + _0x31bb27 + "/" + _0x428675 + "?api_key=" + TMDB_KEY + "&append_to_response=external_ids", {}, 10000);
        if (_0x2d7bba) {
          return {
            title: _0x31bb27 === "tv" ? _0x2d7bba.name : _0x2d7bba.title,
            year: (_0x2d7bba.first_air_date || _0x2d7bba.release_date || "").split("-")[0],
            imdb: _0x2d7bba.imdb_id || _0x2d7bba.external_ids && _0x2d7bba.external_ids.imdb_id || null
          };
        }
      }
    } catch (_0x52d9a6) {
      err("tmdb: " + _0x52d9a6.message);
    }
    return {
      title: _0x428675,
      year: null,
      imdb: null
    };
  });
}
function searchSite(_0x51507a) {
  return __async(this, null, function* () {
    var _0x2f5621 = encodeURIComponent(_0x51507a);
    var _0x20834d = MAIN_URL + "/search.php?q=" + _0x2f5621 + "&per_page=10";
    var _0x1670e2 = yield fetchJson(_0x20834d, {
      headers: {
        Referer: MAIN_URL + "/"
      }
    }, 10000);
    if (!_0x1670e2 || !_0x1670e2.hits || _0x1670e2.hits.length === 0) {
      log("search zero: " + _0x51507a);
      return [];
    }
    var _0x15d020 = [];
    for (var _0x295cfe = 0; _0x295cfe < _0x1670e2.hits.length; _0x295cfe++) {
      var _0x571e85 = _0x1670e2.hits[_0x295cfe].document;
      if (_0x571e85 && _0x571e85.permalink && _0x571e85.post_title) {
        var _0x568db1 = _0x571e85.post_title.match(/\((\d{4})\)/);
        _0x15d020.push({
          title: _0x571e85.post_title,
          href: _0x571e85.permalink,
          year: _0x568db1 ? parseInt(_0x568db1[1]) : null,
          imdb: _0x571e85.imdb_id || null
        });
      }
    }
    log("search found " + _0x15d020.length + " for: " + _0x51507a);
    return _0x15d020;
  });
}
function parsePage(_0x38d805, _0x59fa3b, _0x3d6740) {
  return __async(this, null, function* () {
    if (!_0x3d6740) {
      _0x3d6740 = yield fetchText(_0x38d805, {
        headers: {
          Referer: MAIN_URL + "/"
        }
      }, 12000);
    }
    if (!_0x3d6740) {
      return [];
    }
    var _0x1f5811 = _0x59fa3b != null;
    var _0x4acd25 = _0x1f5811 ? extractSeasonHtml(_0x3d6740, _0x59fa3b) : _0x3d6740;
    if (!_0x4acd25) {
      log("season " + _0x59fa3b + " not found");
      return [];
    }
    var _0x4fd2ea = [];
    var _0x22ce4a = /href="(https?:\/\/mdrive\.lol\/archive\/(\d+)[^"]*)"[^>]*>([\s\S]*?)<\/a>/gi;
    var _0x379837;
    while ((_0x379837 = _0x22ce4a.exec(_0x4acd25)) !== null) {
      var _0x48349b = _0x379837[3].replace(/<[^>]+>/g, "").trim();
      if (_0x1f5811 && /zip/i.test(_0x48349b)) {
        continue;
      }
      var _0x53cc16 = parseQuality(_0x48349b);
      if (_0x53cc16 === "480p") {
        continue;
      }
      var _0x3343db = _0x48349b.match(/\[([\d.]+)\s*(MB|GB|TB)\]/i);
      var _0x4d49ae = _0x3343db ? _0x3343db[0] : "";
      _0x4fd2ea.push({
        id: _0x379837[2],
        url: _0x379837[1],
        label: _0x48349b,
        q: _0x53cc16,
        size: _0x4d49ae
      });
    }
    log("archive links: " + _0x4fd2ea.length + (_0x1f5811 ? " (season " + _0x59fa3b + ")" : ""));
    return _0x4fd2ea;
  });
}
function parseArchive(_0x179c21, _0x47f996) {
  return __async(this, null, function* () {
    var _0x2efa9f = yield fetchText(_0x179c21, {
      headers: {
        Referer: MAIN_URL + "/"
      }
    }, 12000);
    if (!_0x2efa9f) {
      return [];
    }
    var _0x21a79f = [];
    var _0x25a348 = /https?:\/\/hubcloud\.[a-z]+\/drive\/([a-z0-9_]+)/gi;
    var _0x4d087b;
    while ((_0x4d087b = _0x25a348.exec(_0x2efa9f)) !== null) {
      var _0xf0df4b = _0x4d087b[0];
      var _0x4bfc91 = _0x47f996 != null;
      if (_0x4bfc91) {
        var _0x69d020 = Math.max(0, _0x4d087b.index - 300);
        var _0x3ea33d = _0x2efa9f.substring(_0x69d020, _0x4d087b.index);
        var _0x55e850 = /(?:EP|Episode|E)\D*0*(\d+)/gi;
        var _0x293a10;
        var _0x5c397d = -1;
        while ((_0x293a10 = _0x55e850.exec(_0x3ea33d)) !== null) {
          _0x5c397d = parseInt(_0x293a10[1]);
        }
        if (_0x5c397d === -1 || _0x5c397d !== _0x47f996) {
          continue;
        }
      }
      _0x21a79f.push({
        url: _0xf0df4b,
        id: _0x4d087b[1]
      });
    }
    log("archive hosts: " + _0x21a79f.length + (_0x4bfc91 ? " (ep " + _0x47f996 + ")" : ""));
    return _0x21a79f;
  });
}
function minutes() {
  return String(new Date().getMinutes());
}
function decodeBase64(_0x3296ae) {
  if (typeof atob === "function") {
    return atob(_0x3296ae);
  }
  var _0x2adb70 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=";
  var _0x4e36c8 = "";
  _0x3296ae = String(_0x3296ae).replace(/=+$/, "");
  for (var _0x4bd2b3 = 0, _0x4145ab, _0x499df8, _0x3312c6 = 0; _0x499df8 = _0x3296ae.charAt(_0x3312c6++); ~_0x499df8 && (_0x4145ab = _0x4bd2b3 % 4 ? _0x4145ab * 64 + _0x499df8 : _0x499df8, _0x4bd2b3++ % 4) ? _0x4e36c8 += String.fromCharCode(_0x4145ab >> (_0x4bd2b3 * -2 & 6) & 255) : 0) {
    _0x499df8 = _0x2adb70.indexOf(_0x499df8);
  }
  return _0x4e36c8;
}
function resolveHubcloud(_0x38c6c1, _0x2f73f6, _0x52e29f) {
  return __async(this, null, function* () {
    var _0x3f4292 = yield fetchText(_0x38c6c1, {
      headers: {
        Cookie: "xla=s4t",
        Referer: ARCHIVE_DOMAIN + "/"
      }
    }, 12000);
    if (!_0x3f4292) {
      return [];
    }
    var _0x3cdbfa = null;
    var _0x37fde1 = _0x3f4292.match(/var\s+url\s*=\s*'([^']+)'/);
    if (_0x37fde1) {
      _0x3cdbfa = _0x37fde1[1];
    }
    if (!_0x3cdbfa) {
      var _0x54f7b3 = _0x3f4292.match(/<a\s+id="download"\s+(?:x-href|href)="([^"]+)"/);
      if (_0x54f7b3) {
        _0x3cdbfa = _0x54f7b3[1];
        if (!_0x3cdbfa.startsWith("http")) {
          try {
            _0x3cdbfa = decodeBase64(_0x3cdbfa);
          } catch (_0x405955) {}
        }
      }
    }
    if (!_0x3cdbfa) {
      return [];
    }
    var _0x23b14f = yield fetchText(_0x3cdbfa, {
      headers: {
        Cookie: "xla=s4t",
        Referer: _0x38c6c1
      }
    }, 15000);
    if (!_0x23b14f) {
      return [];
    }
    var _0x466e8b = yield extractHubcloudLinks(_0x23b14f, _0x2f73f6, _0x52e29f);
    // Keep the release file name (it states the audio, e.g. "[Hindi + English]").
    var fileName = ((_0x23b14f.match(/<div[^>]*class="[^"]*card-header[^"]*"[^>]*>([\s\S]*?)<\/div>/i) || [])[1] || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    if (fileName) {
      _0x466e8b.forEach(function (link) { link.file = fileName; });
    }
    return _0x466e8b;
  });
}
function refreshDomain() {
  return __async(this, null, function* () {
    if (Date.now() - domainResolvedAt < 14400000) {
      return MAIN_URL;
    }
    var lists = yield Promise.all(DOMAIN_LIST_URLS.map(function (u) {
      return fetchJson(u, {}, 8000);
    }));
    var cands = [];
    lists.forEach(function (l) {
      if (l && l.moviesdrive) {
        var c = String(l.moviesdrive).replace(/\/+$/, "");
        if (cands.indexOf(c) < 0) cands.push(c);
      }
    });
    if (cands.indexOf(MAIN_URL) < 0) cands.push(MAIN_URL);
    var oks = yield Promise.all(cands.map(function (c) {
      return fetchText(c + "/search.php?q=test&per_page=1", {}, 8000).then(function (t) {
        return /"hits"\s*:/.test(t || "");
      });
    }));
    var idx = oks.indexOf(true);
    if (idx >= 0) {
      MAIN_URL = cands[idx];
      domainResolvedAt = Date.now();
    }
    log("site: " + MAIN_URL);
    return MAIN_URL;
  });
}
// Follow hubcloud "10Gbps"/pixel redirect hops manually; the last hop is an HTML wrapper
// (".../dl.php?link=<direct url>") so the direct file URL is taken from its link= param.
function resolvePixelRedirect(url) {
  return __async(this, null, function* () {
    var cur = url;
    for (var hop = 0; hop < 5; hop++) {
      var m = cur.match(/[?&]link=([^&]+)/);
      if (m && hop > 0) {
        try {
          return decodeURIComponent(m[1]);
        } catch (e) {
          return m[1];
        }
      }
      var res = null;
      try {
        res = yield Promise.race([fetch(cur, {
          headers: getHeaders(),
          redirect: "manual"
        }), new Promise(function (_, rej) {
          setTimeout(function () {
            rej(new Error("timeout"));
          }, 8000);
        })]);
      } catch (e) {
        return null;
      }
      if (!res) return null;
      var loc = res.headers && res.headers.get ? res.headers.get("location") : null;
      if (res.status >= 300 && res.status < 400 && loc) {
        cur = loc.indexOf("http") === 0 ? loc : new URL(loc, cur).toString();
        continue;
      }
      if (res.url && res.url !== cur && /[?&]link=/.test(res.url)) {
        cur = res.url;
        continue;
      }
      return hop > 0 && res.ok && !/\.(?:php|html?)(?:\?|$)/i.test(cur) ? cur : null;
    }
    return null;
  });
}
function extractHubcloudLinks(html, quality, size) {
  return __async(this, null, function* () {
    var out = [];
    var pending = [];
    var body = String(html || "").replace(/<!--[\s\S]*?-->/g, "");
    var re = /<a\s[^>]*href="(https?:\/\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
    var m;
    var seen = {};
    while ((m = re.exec(body)) !== null) {
      var href = m[1].replace(/&amp;/g, "&");
      var text = m[2].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
      var lt = text.toLowerCase();
      if (seen[href] || /telegram|\/tg\/go|\.zip(\?|$)/i.test(href + " " + lt)) continue;
      if (!/download|server|fsl|pixel|10gbps|s3/i.test(lt)) continue;
      seen[href] = true;
      if (/fslv2/i.test(lt)) {
        out.push({ type: "FSLv2", url: href, quality: quality, size: size || "" });
      } else if (/fsl/i.test(lt) || /fsl\.|r2\.dev|\.buzz\//i.test(href)) {
        out.push({ type: "FSL", url: href, quality: quality, size: size || "" });
      } else if (/pixeldrain\.[a-z]+\/u\/([A-Za-z0-9]+)/i.test(href)) {
        var pid = href.match(/pixeldrain\.[a-z]+\/u\/([A-Za-z0-9]+)/i)[1];
        // Stale pixeldrain buttons are common; only keep files that still exist.
        pending.push(fetchJson("https://pixeldrain.dev/api/file/" + pid + "/info", {}, 6000).then(function (pid, j) {
          if (j && j.id) out.push({ type: "Pixeldrain", url: "https://pixeldrain.dev/api/file/" + pid + "?download", quality: quality, size: size || "" });
        }.bind(null, pid)));
      } else if (/10gbps/i.test(lt) || /(?:pixel|gpdl\d*)\./i.test(href)) {
        pending.push(resolvePixelRedirect(href).then(function (u) {
          if (u) out.push({ type: "10Gbps", url: u, quality: quality, size: size || "" });
        }));
      } else if (/r2\.cloudflarestorage\.com|workers\.dev/i.test(href)) {
        out.push({ type: "Direct", url: href, quality: quality, size: size || "" });
      }
    }
    if (pending.length) yield Promise.all(pending);
    return out;
  });
}
function dedupe(_0x4a21fe) {
  var _0x3e3cfd = {};
  return (_0x4a21fe || []).filter(function (_0x2443fa) {
    if (!_0x2443fa || !_0x2443fa.url || _0x3e3cfd[_0x2443fa.url]) {
      return false;
    }
    _0x3e3cfd[_0x2443fa.url] = true;
    return true;
  });
}
function pad2(_0xadde42) {
  if (_0xadde42 != null && _0xadde42 < 10) {
    return "0" + _0xadde42;
  } else {
    return String(_0xadde42);
  }
}
function getStreams(_0x422544, _0x22e02e, _0x23bfb7, _0x452dc8) {
  return __async(this, null, function* () {
    try {
      log("request: id=" + _0x422544 + " type=" + _0x22e02e + " s=" + _0x23bfb7 + " e=" + _0x452dc8);
      var _both = yield Promise.all([getMedia(_0x422544, _0x22e02e), refreshDomain()]);
      var _0x80a9ba = _both[0];
      if (!_0x80a9ba || !_0x80a9ba.title) {
        return [];
      }
      var _0x3c2b61 = _0x22e02e === "tv" || _0x22e02e === "series";
      var _0x32690e = _0x23bfb7 != null ? Number(_0x23bfb7) : null;
      var _0x4b55d2 = _0x452dc8 != null ? Number(_0x452dc8) : null;
      log("resolved: \"" + _0x80a9ba.title + "\" (" + (_0x80a9ba.year || "?") + ")");
      var _0x3625dd;
      var _0x5a4b70;
      var _0x1ee22f = null;
      var _0x30d5f4 = null;
      if (_0x80a9ba.imdb && _0x80a9ba.imdb.indexOf("tt") === 0) {
        _0x3625dd = yield searchSite(_0x80a9ba.imdb);
        if (_0x3c2b61 && _0x32690e != null) {
          for (_0x5a4b70 = 0; _0x5a4b70 < _0x3625dd.length; _0x5a4b70++) {
            if (_0x3625dd[_0x5a4b70].imdb !== _0x80a9ba.imdb) {
              continue;
            }
            var _0x53e4fd = _0x3625dd[_0x5a4b70].href.indexOf("http") === 0 ? _0x3625dd[_0x5a4b70].href : MAIN_URL + _0x3625dd[_0x5a4b70].href;
            var _0x38d8cb = yield fetchText(_0x53e4fd, {
              headers: {
                Referer: MAIN_URL + "/"
              }
            }, 12000);
            if (_0x38d8cb && extractSeasonHtml(_0x38d8cb, _0x32690e) !== null) {
              _0x1ee22f = _0x3625dd[_0x5a4b70];
              _0x30d5f4 = _0x38d8cb;
              log("imdb season match: " + _0x1ee22f.title);
              break;
            }
          }
        } else {
          for (_0x5a4b70 = 0; _0x5a4b70 < _0x3625dd.length; _0x5a4b70++) {
            if (_0x3625dd[_0x5a4b70].imdb === _0x80a9ba.imdb) {
              _0x1ee22f = _0x3625dd[_0x5a4b70];
              log("imdb exact match: " + _0x1ee22f.title);
              break;
            }
          }
        }
      }
      if (!_0x1ee22f) {
        _0x3625dd = yield searchSite(_0x80a9ba.title);
        for (_0x5a4b70 = 0; _0x5a4b70 < _0x3625dd.length; _0x5a4b70++) {
          if (isStrictMatch(_0x80a9ba.title, _0x80a9ba.year, _0x3625dd[_0x5a4b70].title, _0x3625dd[_0x5a4b70].year)) {
            var _0x53e4fd = _0x3625dd[_0x5a4b70].href.indexOf("http") === 0 ? _0x3625dd[_0x5a4b70].href : MAIN_URL + _0x3625dd[_0x5a4b70].href;
            var _0x38d8cb = yield fetchText(_0x53e4fd, {
              headers: {
                Referer: MAIN_URL + "/"
              }
            }, 12000);
            if (!_0x3c2b61 || extractSeasonHtml(_0x38d8cb, _0x32690e) !== null) {
              _0x1ee22f = _0x3625dd[_0x5a4b70];
              _0x30d5f4 = _0x38d8cb;
              log("title match: " + _0x1ee22f.title);
              break;
            }
          }
        }
      }
      if (!_0x1ee22f) {
        log("no match");
        return [];
      }
      if (!_0x30d5f4) {
        var _0x1cf2f4 = _0x1ee22f.href.indexOf("http") === 0 ? _0x1ee22f.href : MAIN_URL + _0x1ee22f.href;
        _0x30d5f4 = yield fetchText(_0x1cf2f4, {
          headers: {
            Referer: MAIN_URL + "/"
          }
        }, 12000);
        if (!_0x30d5f4) {
          return [];
        }
      }
      var _0x5ca7fc = extractSiteTitle(_0x30d5f4);
      var _0x175107 = "";
      if (_0x3c2b61) {
        _0x175107 = (_0x5ca7fc || _0x80a9ba.title) + " [S" + pad2(_0x32690e) + "E" + pad2(_0x4b55d2) + "]";
      }
      var _0x37c3c7 = yield parsePage(_0x1ee22f.href.indexOf("http") === 0 ? _0x1ee22f.href : MAIN_URL + _0x1ee22f.href, _0x32690e, _0x30d5f4);
      _0x37c3c7 = _0x37c3c7.filter(function (_0x42c250) {
        return _0x42c250.q !== "480p";
      });
      if (_0x37c3c7.length === 0) {
        log("no 720p/1080p/4k archives");
        return [];
      }
      log("processing " + _0x37c3c7.length + " archive links");
      var _0xd321cf = [];
      var _archives = yield Promise.all(_0x37c3c7.map(function (_0x46b460) {
        return parseArchive(_0x46b460.url, _0x4b55d2).catch(function () {
          return [];
        });
      }));
      _archives.forEach(function (_0x457ccf, _i) {
        _0x457ccf.forEach(function (_0x5ab293) {
          _0xd321cf.push({
            url: _0x5ab293.url,
            q: _0x37c3c7[_i].q,
            size: _0x37c3c7[_i].size
          });
        });
      });
      if (_0xd321cf.length === 0) {
        log("no hubcloud hosts");
        return [];
      }
      log("resolving " + _0xd321cf.length + " hubcloud links");
      var _0x17b524 = yield Promise.all(_0xd321cf.map(function (_0x3e9a8a) {
        return resolveHubcloud(_0x3e9a8a.url, _0x3e9a8a.q, _0x3e9a8a.size).catch(function () {
          return [];
        });
      }));
      var _0x38b1ee = [];
      _0x17b524.forEach(function (_0x4c192e) {
        _0x4c192e.forEach(function (_0x18407c) {
          _0x38b1ee.push(_0x18407c);
        });
      });
      if (_0x38b1ee.length === 0) {
        log("no FSL streams resolved");
        return [];
      }
      var _0x15c9cb = _0x3c2b61 && _0x175107 ? _0x175107 : _0x5ca7fc;
      var _0x547bcd = [];
      _0x38b1ee.forEach(function (_0x45713d) {
        var _0x50ca8b = _0x45713d.size ? " " + _0x45713d.size : "";
        var _0x33e317 = _0x15c9cb + " - " + PROVIDER_NAME;
        _0x547bcd.push({
          name: _0x33e317,
          title: _0x45713d.file || "Auto",
          url: _0x45713d.url,
          quality: _0x45713d.quality,
          size: "(" + _0x45713d.type + ")" + _0x50ca8b,
          behaviorHints: {
            notWebReady: true,
            proxyHeaders: {
              request: {
                Referer: ARCHIVE_DOMAIN + "/"
              }
            }
          }
        });
      });
      _0x547bcd = dedupe(_0x547bcd);
      var _0x196043 = {
        "2160p": 4,
        "1080p": 3,
        "720p": 2,
        HD: 1
      };
      _0x547bcd.sort(function (_0xc2ae38, _0x50b6d5) {
        function _0x520980(_0x1bf9bf) {
          if (_0x1bf9bf.indexOf("(FSLv2)") !== -1) {
            return 1;
          } else {
            return 0;
          }
        }
        var _0x25eccc = _0x520980(_0xc2ae38.name);
        var _0x217a05 = _0x520980(_0x50b6d5.name);
        if (_0x25eccc !== _0x217a05) {
          return _0x217a05 - _0x25eccc;
        }
        return (_0x196043[_0x50b6d5.quality] || 0) - (_0x196043[_0xc2ae38.quality] || 0);
      });
      log("returning " + _0x547bcd.length + " streams");
      return _0x547bcd;
    } catch (_0xec3640) {
      err("fatal: " + _0xec3640.message);
      return [];
    }
  });
}
if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    getStreams: getStreams
  };
} else {
  global.getStreams = getStreams;
}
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
