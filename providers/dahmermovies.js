// DahmerMovies — open directory index at a.111477.xyz, proxied through p.111477.xyz.
// Readable rewrite of the previous obfuscated build (same endpoints/output shape).
// 2026-12: TV results are now filtered to the requested episode (previously the
// first five files of the season folder were returned regardless of episode),
// and the "Season 01" / "Season 1" folder variants are probed in parallel.
console.log("[DahmerMovies] Initializing Scraper");
var TMDB_API_KEY = "439c478a771f35c05022f9feabcca01c";
var DAHMER_MOVIES_API = "https://a.111477.xyz";
var DAHMER_WORKER_API = "https://p.111477.xyz/bulk?u=";
var UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";
var REQUEST_TIMEOUT_MS = 10000;
var MAX_RESULTS = 5;

async function makeRequest(url) {
  try {
    const request = fetch(url, { headers: { "User-Agent": UA, Referer: DAHMER_MOVIES_API + "/" } });
    const timeout = new Promise((resolve) => setTimeout(() => resolve({ ok: false, timedOut: true }), REQUEST_TIMEOUT_MS));
    return await Promise.race([request, timeout]);
  } catch (e) {
    return { ok: false };
  }
}

function parseLinks(html) {
  const links = [];
  const rowRe = /<tr[^>]*>([\s\S]*?)<\/tr>/gi;
  let row;
  while ((row = rowRe.exec(html)) !== null) {
    const cells = row[1];
    const anchor = cells.match(/<a[^>]*href=["']([^"']*)["'][^>]*>([^<]*)<\/a>/i);
    const size = cells.match(/<td[^>]*>(\d+(?:\.\d+)?\s?[KMGT]B)<\/td>/i);
    if (!anchor) continue;
    const href = anchor[1];
    const text = anchor[2].trim();
    if (text && href !== "../" && /\.(mkv|mp4|avi|webm|m3u8)$/i.test(text)) {
      links.push({ text, href, size: size ? size[1].trim() : "N/A" });
    }
  }
  return links;
}

function matchesEpisode(fileName, season, episode) {
  const s = Number(season);
  const e = Number(episode);
  const re = /\bS(\d{1,2})\s*E(\d{1,3})(?:\s*-?\s*E?(\d{1,3}))?/gi;
  let m;
  while ((m = re.exec(fileName)) !== null) {
    if (Number(m[1]) !== s) continue;
    const first = Number(m[2]);
    const last = m[3] ? Number(m[3]) : first;
    if (e >= first && e <= last) return true;
  }
  const alt = fileName.match(/\b(\d{1,2})x(\d{1,3})\b/i);
  return !!alt && Number(alt[1]) === s && Number(alt[2]) === e;
}

async function fetchFirstOk(urls) {
  // Probe every candidate folder at once and keep the first one (in priority order) that exists.
  const responses = await Promise.all(urls.map(async (url) => {
    const res = await makeRequest(url);
    if (!res || !res.ok) return null;
    try {
      return { url, html: await res.text() };
    } catch (e) {
      return null;
    }
  }));
  return responses.find(Boolean) || null;
}

async function invokeDahmerMovies(title, year, season = null, episode = null) {
  const cleanTitle = title.replace(/:/g, "");
  const isTv = season !== null && season !== undefined;
  const paths = isTv
    ? [
        "/tvs/" + encodeURIComponent(cleanTitle) + "/Season%20" + (season < 10 ? "0" + season : season) + "/",
        "/tvs/" + encodeURIComponent(cleanTitle) + "/Season%20" + season + "/"
      ]
    : ["/movies/" + encodeURIComponent(cleanTitle + " (" + year + ")") + "/"];

  const listing = await fetchFirstOk(paths.map((p) => DAHMER_MOVIES_API + p));
  if (!listing) return [];

  let files = parseLinks(listing.html);
  if (isTv && episode !== null && episode !== undefined) {
    files = files.filter((f) => matchesEpisode(f.text, season, episode));
  }
  files.sort((a, b) => /2160p|4k/i.test(b.text) - /2160p|4k/i.test(a.text));

  const plainTitle = /^[a-zA-Z0-9\s?!\-:]+$/.test(title);
  return files.slice(0, MAX_RESULTS).map((file) => {
    let fileUrl;
    if (file.href.startsWith("http")) {
      fileUrl = file.href;
    } else if (file.href.includes("/movies/") || file.href.includes("/tvs/")) {
      fileUrl = DAHMER_MOVIES_API + (file.href.startsWith("/") ? "" : "/") + file.href;
    } else {
      fileUrl = listing.url + file.href;
    }
    fileUrl = decodeURI(fileUrl.replace(/([^:]\/)\/+/g, "$1"));

    const name = file.text;
    let language = "Original";
    if (/\b(HIN|TAM|TEL|Multi|Dual|DUB|Multi-Audio|MULTI)\b/i.test(name)) language = "Multi Audio";
    else if (plainTitle && /\b(Eng|English)\b/i.test(name)) language = "English";
    const ext = name.match(/\.(mkv|mp4|m3u8|avi|webm)$/i);
    const format = ext ? ext[1].toUpperCase() : "LINK";
    const qualityMatch = name.match(/\b(2160p|1080p|720p|4k)\b/i);
    const quality = qualityMatch ? qualityMatch[0] : "1080p";
    const label = name.replace(/\.(mkv|mp4|avi|webm|m3u8)$/i, "").replace(/[\[\]()._-]/g, " ").replace(/\s+/g, " ").trim();

    return {
      name: "DahmerMovies",
      title: "📺 " + quality + "  |  🌐 " + language + "  |  💾 " + file.size + "  |  🎞️ " + format + "  |  ℹ️ " + label,
      url: DAHMER_WORKER_API + encodeURI(fileUrl),
      quality: quality.toLowerCase(),
      headers: {
        "User-Agent": UA,
        Referer: DAHMER_MOVIES_API + "/",
        Connection: "keep-alive",
        Accept: "*/*",
        Range: "bytes=0-"
      },
      provider: "dahmermovies"
    };
  });
}

async function getStreams(tmdbId, mediaType = "movie", season = null, episode = null) {
  try {
    const type = mediaType === "tv" ? "tv" : "movie";
    const res = await makeRequest("https://api.themoviedb.org/3/" + type + "/" + tmdbId + "?api_key=" + TMDB_API_KEY);
    if (!res || !res.ok) return [];
    const data = await res.json();
    const title = type === "tv" ? data.name : data.title;
    const date = type === "tv" ? data.first_air_date : data.release_date;
    const year = date ? date.substring(0, 4) : undefined;
    if (!title) return [];
    return await invokeDahmerMovies(title, year, type === "tv" ? Number(season || 1) : null, type === "tv" ? Number(episode || 1) : null);
  } catch (e) {
    console.log("[DahmerMovies] Error: " + (e && e.message ? e.message : e));
    return [];
  }
}

if (typeof module !== "undefined") {
  module.exports = { getStreams: getStreams };
} else {
  global.getStreams = getStreams;
}
