// VidFast provider (readable rewrite, 2026-12).
// Flow (mirrors https://github.com/smy778/EncDecEndpoints/blob/main/samples/vidfast.py):
//   page -> "en" token -> enc-dec stage=1 -> POST stage1 (CSRF) -> enc-dec stage=2
//   -> POST servers -> dec-vidfast -> POST stream/<data> per server -> dec-vidfast -> url
// Notes:
//   * The page itself must be fetched WITHOUT X-Requested-With (vidfast answers 403 to it).
//   * The old enc-dec API (`version=1`) is gone; it now takes `stage=1|2`.

var VIDFAST_BASE = "https://vidfast.vc";
var DECRYPT_API = "https://enc-dec.app/api";
var UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Safari/537.36";
var PAGE_HEADERS = { "User-Agent": UA, Referer: VIDFAST_BASE + "/" };
var XHR_HEADERS = { "User-Agent": UA, Referer: VIDFAST_BASE + "/", "X-Requested-With": "XMLHttpRequest" };
var REQUEST_TIMEOUT = 10000;

function timedFetch(url, options) {
  var opts = Object.assign({ method: "GET" }, options || {});
  var timer = null;
  try {
    var controller = new AbortController();
    opts.signal = controller.signal;
    timer = setTimeout(function () { controller.abort(); }, REQUEST_TIMEOUT);
  } catch (_) {}
  return fetch(url, opts).then(function (res) {
    if (timer) clearTimeout(timer);
    return res;
  }, function (err) {
    if (timer) clearTimeout(timer);
    throw err;
  });
}

function encDecResult(json, label) {
  if (!json || Number(json.status) !== 200 || json.result == null || json.result === "") {
    throw new Error(label + " failed: " + (json && (json.error || json.status)));
  }
  return json.result;
}

function decVidfast(text) {
  return timedFetch(DECRYPT_API + "/dec-vidfast", {
    method: "POST",
    headers: { "Content-Type": "application/json", "User-Agent": UA },
    body: JSON.stringify({ text: text })
  }).then(function (r) { return r.json(); }).then(function (j) { return encDecResult(j, "dec-vidfast"); });
}

function sortQuality(q) {
  if (!q) return "Auto";
  var l = q.toLowerCase();
  if (l.indexOf("auto") >= 0) return "Auto";
  if (/2160|4k|uhd/.test(l)) return "​" + q;
  if (/1080|fhd/.test(l)) return "​​" + q;
  if (/720|hd/.test(l)) return "​​​" + q;
  if (/480|sd/.test(l)) return "​​​​" + q;
  if (/360/.test(l)) return "​​​​​" + q;
  return "​​​​" + q;
}

async function parseMasterM3u8(url, headers) {
  try {
    var text = await (await timedFetch(url, { headers: headers })).text();
    var base = url.substring(0, url.lastIndexOf("/") + 1);
    var out = [];
    var re = /#EXT-X-STREAM-INF:.*?RESOLUTION=(\d+)x(\d+).*?\n([^\n]+)/g;
    var m;
    while ((m = re.exec(text)) !== null) {
      var h = parseInt(m[2], 10);
      if (h < 720) continue;
      var u = m[3].trim();
      if (!/^https?:/i.test(u)) u = u.charAt(0) === "/" ? new URL(url).origin + u : base + u;
      out.push({ quality: h + "p", url: u });
    }
    return out;
  } catch (_) {
    return [];
  }
}

async function fetchServerStream(server, streamBase, headers) {
  if (!server || !server.data) return [];
  var name = server.name || "Default";
  var description = server.description || "";
  var encrypted = await (await timedFetch(streamBase + "/" + server.data, { method: "POST", headers: headers })).text();
  if (!encrypted || !encrypted.trim()) return [];
  var result = await decVidfast(encrypted);
  if (!result || !result.url) return [];
  var url = result.url;
  var is4k = result["4kAvailable"] === true || /4k/i.test(description);
  var fixedQuality = is4k ? "2160p" : "1080p";
  var isHls = url.indexOf(".m3u8") >= 0;
  var streams = [{
    name: "Vidfast [" + name + "]",
    title: isHls ? "Auto" : (description || fixedQuality),
    url: url,
    quality: isHls ? "Auto" : fixedQuality,
    type: isHls ? "m3u8" : (/\.(mp4|mkv)/i.test(url) ? "video" : null),
    headers: headers,
    provider: "vidfast"
  }];
  if (isHls) {
    var variants = await parseMasterM3u8(url, headers);
    variants.forEach(function (v) {
      streams.push({ name: "Vidfast [" + name + "]", title: v.quality, url: v.url, quality: v.quality, type: "m3u8", headers: headers, provider: "vidfast" });
    });
  }
  return streams;
}

async function getStreams(tmdbId, mediaType, season, episode) {
  try {
    var isTv = mediaType === "tv" || mediaType === "series";
    if (isTv && (season == null || episode == null)) return [];
    var pageUrl = isTv
      ? VIDFAST_BASE + "/tv/" + tmdbId + "/" + season + "/" + episode + "/"
      : VIDFAST_BASE + "/movie/" + tmdbId + "/";
    var html = await (await timedFetch(pageUrl, { headers: PAGE_HEADERS })).text();
    var tokenMatch = html.match(/\\"(?:en|token)\\":\\"(.*?)\\"/);
    if (!tokenMatch) {
      console.log("[VidFast] No encoded token found in page");
      return [];
    }

    var stage1 = encDecResult(await (await timedFetch(DECRYPT_API + "/enc-vidfast?text=" + encodeURIComponent(tokenMatch[1]) + "&stage=1")).json(), "enc stage1");
    var stage1Res = await timedFetch(stage1.stage1, { method: "POST", headers: Object.assign({}, XHR_HEADERS, { "X-CSRF-Token": stage1.token }) });
    var stage1Text = await stage1Res.text();
    if (!stage1Res.ok) {
      console.log("[VidFast] stage1 HTTP " + stage1Res.status + " (enc-dec route mapping is out of date)");
      return [];
    }

    var stage2 = encDecResult(await (await timedFetch(DECRYPT_API + "/enc-vidfast?text=" + encodeURIComponent(stage1Text) + "&stage=2")).json(), "enc stage2");
    if (!stage2.servers || !stage2.stream || !stage2.token) return [];
    var headers = Object.assign({}, XHR_HEADERS, { "X-CSRF-Token": stage2.token });

    var serversEncrypted = await (await timedFetch(stage2.servers, { method: "POST", headers: headers })).text();
    var servers = await decVidfast(serversEncrypted);
    if (!Array.isArray(servers) || servers.length === 0) return [];
    console.log("[VidFast] Found " + servers.length + " server(s)");

    var results = await Promise.all(servers.map(function (s) {
      return fetchServerStream(s, stage2.stream, headers).catch(function () { return []; });
    }));
    var streams = [];
    results.forEach(function (list) { streams.push.apply(streams, list); });
    return streams.map(function (s) { return Object.assign({}, s, { quality: sortQuality(s.quality) }); });
  } catch (e) {
    console.log("[VidFast] Error: " + (e && e.message));
    return [];
  }
}

module.exports = { getStreams: getStreams };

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
