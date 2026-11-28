# Provider verification status

Updated 2026-11-29. Stream discovery, valid manifests, decoded playback, and all-server coverage are different checks. These records describe the evidence actually obtained.

## November 29 MovieBox episode lookup update (MovieBox 1.6.6)

MovieBox now treats `tv`, `tv-series`, `series`, `show`, `anime`, `anime-series`, and `episodic` requests as episode lookups, preserving the selected season and episode through candidate matching and stream requests. When the exact play-info v2 response has no usable stream, it tries the legacy exact-episode play-info route; if that also yields no usable stream, resource lookup checks both season/episode-scoped routes and the unscoped series collection. Collection rows are still accepted only when their explicit season and episode exactly match the request. Movies keep their previous path. The current Morrow runtime check decoded Fight Club; the Mandalorian S1E1 attempt timed out before the provider returned, so this run does not independently certify the episode path end to end.

## November 29 availability cleanup (manifest 1.7.8)

Temporarily disabled VidEasy, ShowBox, CINEBY, CinemaCity, MoviesMod, Goated, GramCinema, VidRock, and ZinkMovies after the November 27 Morrow-runtime audit returned no playable samples. The audit attributed those failures to login/token gating, repeated `api.speedracelight.com` HTTP 523 responses, Cloudflare HTTP 403, or redirect/ad-shortener destinations. Their adapter source files remain in the repository so they can be re-enabled after a working endpoint is confirmed. This is a dated availability snapshot, not a claim that the sites are permanently gone.

Kept 4KHDHub enabled because the same Morrow runtime decoded a 2160p sample; it remains intermittent and some hosts return 403/timeouts. Kept MovieBox and DramaChi enabled because sampled real API results included correctly matched episodes and decoded media, including MovieBox multilingual variants and DramaChi Hindi/Original/English variants. A returned link or subtitle/audio label alone does not count as a playback pass.

| Provider | Evidence / remaining work |
|---|---|
| 4KHDHub | Morrow runtime rechecks, 2026-11-27: Fight Club returned nine candidates. A 2160p MKV candidate decoded with HEVC video, E-AC-3/DTS audio, and subtitle tracks. Repeated checks also saw source-host timeouts/HTTP 403 among the first three candidates, so this is an intermittent provider-side host condition; not every candidate is usable. The manifest declares MKV and the provider version is bumped to 1.6.5 to force clients to refresh. |
| UHDMovies | Existing adapter; complete correct-content/native playback coverage not yet certified. |
| VegaMovies | Existing adapter; complete correct-content/native playback coverage not yet certified. |
| MovieBox | Updated 2026-11-27 to match MovieBox-TUI's current API profile and start on `api6.aoneroom.com`, including visitor-login, client metadata, and exact search parameters. Morrow-runtime checks returned playable candidates for Fight Club, The Mandalorian S1E1/S3E1, Reacher S1E1/S2E1, and Breaking Bad S1E1/S5E1. The sampled direct streams passed ffprobe with HEVC video (and AAC audio where present); MovieBox TV cases returned up to ten exact-episode candidates. Version 1.6.6 also normalizes episodic media type aliases and falls back across exact play-info/resource routes plus an exact-filtered season collection lookup. These title samples do not certify every catalog entry or server. |
| DramaChi | Added 2026-11-27 from the MovieBox-TUI provider set. Morrow-runtime test for Queen of Tears (TMDB 215720), S1E16 returns three exact-episode language variants: Hindi Dub, Original, and English Dub. Hindi Dub and Original both passed ffprobe with HEVC video and AAC audio; broader title coverage is not certified. |
| VidSrc | Existing adapter; complete correct-content/native playback coverage not yet certified. |
| VidLink | Existing adapter; complete correct-content/native playback coverage not yet certified. |
| VidEasy | Disabled in manifest 1.7.8 after 0 playable results in the 2026-11-27 Morrow-runtime audit; upstream speedracelight API returned HTTP 523. |
| ShowBox | Disabled in manifest 1.7.8 after 0 playable results in the 2026-11-27 Morrow-runtime audit; current adapter path requires a token/login unavailable to this integration. |
| CINEBY | Disabled in manifest 1.7.8 after 0 playable results in the 2026-11-27 Morrow-runtime audit; upstream speedracelight API returned HTTP 523. |
| CinemaCity | Disabled in manifest 1.7.8 after 0 playable results in the 2026-11-27 Morrow-runtime audit; site was blocked with HTTP 403. |
| Dahmermovies | Existing adapter; complete correct-content/native playback coverage not yet certified. |
| DAHMERMOVIES-4K | Existing adapter; complete correct-content/native playback coverage not yet certified. |
| HDHub4u | Existing adapter; complete correct-content/native playback coverage not yet certified. |
| MoviesDrive | Existing adapter; complete correct-content/native playback coverage not yet certified. |
| MoviesMod | Disabled in manifest 1.7.8 after the 2026-11-27 audit found redirect/ad-shortener destinations instead of a validated stream. |
| Movies4u | Existing adapter; complete correct-content/native playback coverage not yet certified. |
| MoviesHunt | Existing adapter; complete correct-content/native playback coverage not yet certified. |
| AllMovieLand | Existing adapter; complete correct-content/native playback coverage not yet certified. |
| Kisskh | Exact identity and episode adapter changes need final live verification. |
| PlayIMDb | Existing adapter; complete correct-content/native playback coverage not yet certified. |
| Castle | Existing adapter; complete correct-content/native playback coverage not yet certified. |
| CineFreak | Existing adapter; complete correct-content/native playback coverage not yet certified. |
| 1Shows | Exact catalog and media checks updated; no current selected native source verified. |
| CTGMovies | Existing adapter; complete correct-content/native playback coverage not yet certified. |
| DesiFlix | Existing adapter; complete correct-content/native playback coverage not yet certified. |
| Einthustan | Existing adapter; complete correct-content/native playback coverage not yet certified. |
| FibWatch | Existing adapter; complete correct-content/native playback coverage not yet certified. |
| Goated | Disabled in manifest 1.7.8 after 0 playable results in the 2026-11-27 Morrow-runtime audit; upstream speedracelight API returned HTTP 523. |
| GramCinema | Disabled in manifest 1.7.8 after 0 playable results in the 2026-11-27 Morrow-runtime audit; current adapter path requires a token/login unavailable to this integration. |
| MovieBlast | Existing adapter; complete correct-content/native playback coverage not yet certified. |
| Movix VF | Existing adapter; complete correct-content/native playback coverage not yet certified. |
| NetMirror | Existing adapter; complete correct-content/native playback coverage not yet certified. |
| Purstream | Existing adapter; complete correct-content/native playback coverage not yet certified. |
| VidFast | Existing adapter; complete correct-content/native playback coverage not yet certified. |
| VidLove | Existing adapter; complete correct-content/native playback coverage not yet certified. |
| VidRock | Disabled in manifest 1.7.8 after 0 playable results in the 2026-11-27 Morrow-runtime audit; upstream speedracelight API returned HTTP 523. |
| ZinkMovies | Disabled in manifest 1.7.8 after the 2026-11-27 audit found redirect/ad-shortener destinations instead of a validated stream. |
| OnlyKDrama | Existing adapter; complete correct-content/native playback coverage not yet certified. |
| RiveStream | Disabled pending stable playback. Oct 9 selected Reacher S2E1 and Fight Club sources decoded at 720p, but Reacher S1E1 returned zero validated sources. |
| CinemaBZ | Enabled genuine public-server adapter. Oct 9 Reacher S1E1/S2E1 and Fight Club selected CookieBakers source decoded through Morrow (1080p/1920x960). Every server/title not certified. |

| StreamFlix | Candidate added then disabled on 2026-11-27: Morrow QuickJS returned 3 Fight Club links and one Mandalorian S1E1 fallback, but ffprobe got 404 for the first movie URL and DNS failures for both remaining movie URLs. No media decoded; kept disabled pending valid source endpoints. Adapted from michat88/nuvio-providers under GPL-3.0; TMDB key read from Morrow runtime. |
